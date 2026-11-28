import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import axios from 'axios';
import bcrypt from 'bcryptjs';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { createApp } from '../app.js';
import { connectDatabase, disconnectDatabase, startMemoryMongoServer } from '../config/db.js';
import { ensureDefaultSeedData } from '../utils/seedData.js';
import { env } from '../config/env.js';
import { computeHmacSha256 } from '../utils/crypto.js';
import { setRazorpayClientOverride } from '../services/payment/razorpayService.js';
import { setGeminiClientOverride, generateCopilotResponse } from '../services/ai/geminiService.js';
import { fetchCpcbObservations, parseCpcbTimestamp } from '../services/airQuality/cpcbAdapter.js';
import { fetchOpenAqLocations, clearOpenAqCache } from '../services/airQuality/openaqAdapter.js';
import { fetchOpenMeteoAirObservations } from '../services/airQuality/openMeteoAirAdapter.js';
import { searchAirQuality } from '../services/airQuality/airQualityService.js';
import {
  calculateCpcbNaqi,
  computeFreshnessDetails,
  computePollutantSubIndex,
  formatPollutantValue,
  resolveAqiResult,
} from '../services/airQuality/aqiRules.js';
import { validateAndNormalizeUnit } from '../services/airQuality/unitRegistry.js';
import {
  User,
  UserProfile,
  Feedback,
  Plan,
  Order,
  Payment,
  Subscription,
  Invoice,
  Refund,
  MonitoringStation,
  AirQualityMeasurement,
  ApiSyncLog,
} from '../models/index.js';
import { fulfillCapturedPayment } from '../services/payment/paymentFulfillmentService.js';
import {
  buildPersonalizedRecommendations,
  buildDailyRoutinePlan,
} from '../services/recommendationEngine.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

let mongod;
let app;
let adminToken = '';

before(async () => {
  env.nodeEnv = 'test';
  env.dataGovInApiKey = '';
  env.openaqApiKey = '';
  env.geminiApiKey = '';
  env.razorpayKeyId = '';
  env.razorpayKeySecret = '';
  env.razorpayWebhookSecret = '';
  mongod = await startMemoryMongoServer();
  await connectDatabase(mongod.getUri());
  await ensureDefaultSeedData();

  const pwdHash = await bcrypt.hash('StrongPass123', 10);
  const admin = await User.create({
    name: 'Readiness Admin',
    email: 'readiness.admin@breathewise.test',
    passwordHash: pwdHash,
    role: 'admin',
    permissions: ['all'],
    status: 'active',
    emailVerified: true,
    acceptedTermsAt: new Date(),
  });
  await UserProfile.create({ userId: admin._id });

  app = createApp();
  const loginRes = await request(app).post('/api/auth/login').send({
    email: 'readiness.admin@breathewise.test',
    password: 'StrongPass123',
  });
  adminToken = loginRes.body.data.token;
});

after(async () => {
  env.nodeEnv = 'test';
  env.razorpayKeyId = '';
  env.razorpayKeySecret = '';
  env.razorpayWebhookSecret = '';
  env.geminiApiKey = '';
  setRazorpayClientOverride(null);
  setGeminiClientOverride(null);
  await disconnectDatabase();
  if (mongod) await mongod.stop();
});

describe('BreatheWise AI — Production Readiness, RBAC, Refunds, AI & Pipeline Suite', () => {
  it('22. Health endpoints (/live, /ready, /health) accurately reflect connected and disconnected DB state', async () => {
    const live = await request(app).get('/api/health/live');
    assert.equal(live.status, 200);
    assert.equal(live.body.status, 'alive');

    const ready = await request(app).get('/api/health/ready');
    assert.equal(ready.status, 200);
    assert.equal(ready.body.status, 'ready');
    assert.equal(ready.body.database, 'connected');

    // Temporarily disconnect Mongoose (without stopping mongod) to verify fail-closed 503 readiness
    await disconnectDatabase();
    const downReady = await request(app).get('/api/health/ready');
    assert.equal(downReady.status, 503);
    assert.equal(downReady.body.status, 'unavailable');

    const downHealth = await request(app).get('/api/health');
    assert.equal(downHealth.status, 503);
    assert.equal(downHealth.body.status, 'unavailable');

    const blockedDbRoute = await request(app).get('/api/plans');
    assert.equal(blockedDbRoute.status, 503);
    assert.equal(blockedDbRoute.body.error.code, 'DATABASE_UNAVAILABLE');

    // Reconnect for remaining tests and confirm the connection is fully ready
    // before proceeding, by waiting for readyState === 1 (up to 15 s).
    const reconnected = await connectDatabase(mongod.getUri());
    assert.equal(reconnected, true);
    // Wait for the mongoose connection to be fully ready (readyState 1 = connected)
    // The reconnect is async inside mongoose; give it up to 15 s to settle.
    {
      const { default: mongoose } = await import('mongoose');
      const deadline = Date.now() + 15000;
      while (mongoose.connection.readyState !== 1 && Date.now() < deadline) {
        await new Promise((r) => setTimeout(r, 100));
      }
      assert.equal(
        mongoose.connection.readyState,
        1,
        'DB must be fully connected (readyState=1) before proceeding to Test 23'
      );
      // Confirm with a lightweight ping
      await mongoose.connection.db.admin().ping();
    }
  });

  it('23. Session revocation on logout blocks subsequent token use & production seed never inserts demo accounts', async () => {
    const reg = await request(app).post('/api/auth/register').send({
      name: 'Session Check User',
      email: 'session.check@breathewise.test',
      password: 'Password123',
      confirmPassword: 'Password123',
      acceptTerms: true,
    });
    assert.equal(reg.status, 201);
    const token = reg.body.data.token;

    const okMe = await request(app).get('/api/auth/me').set('Authorization', `Bearer ${token}`);
    assert.equal(okMe.status, 200);

    const logoutRes = await request(app).post('/api/auth/logout').set('Authorization', `Bearer ${token}`);
    assert.equal(logoutRes.status, 200);

    const revokedMe = await request(app).get('/api/auth/me').set('Authorization', `Bearer ${token}`);
    assert.equal(revokedMe.status, 401);
    assert.equal(revokedMe.body.error.code, 'SESSION_REVOKED');

    // Production seed must never create dev demo users
    const prevEnv = env.nodeEnv;
    env.nodeEnv = 'production';
    await ensureDefaultSeedData({ includeDevRecords: true });
    env.nodeEnv = prevEnv;
    const leakedDemo = await User.findOne({ email: 'admin@breathewise.local' });
    assert.equal(leakedDemo, null);
  });

  it('24. Staff granular permission enforcement blocks unauthorized staff groups with 403', async () => {
    // Staff 1: view_dashboard ONLY
    const s1 = await request(app)
      .post('/api/admin/staff')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: 'Dashboard Staff',
        email: 'dash.staff@breathewise.test',
        password: 'Password123',
        permissions: ['view_dashboard'],
      });
    assert.equal(s1.status, 201);

    const s1Login = await request(app).post('/api/auth/login').send({
      email: 'dash.staff@breathewise.test',
      password: 'Password123',
    });
    const s1Token = s1Login.body.data.token;

    assert.equal((await request(app).get('/api/staff/dashboard').set('Authorization', `Bearer ${s1Token}`)).status, 200);
    assert.equal((await request(app).get('/api/staff/providers').set('Authorization', `Bearer ${s1Token}`)).status, 403);
    assert.equal((await request(app).get('/api/staff/feedback').set('Authorization', `Bearer ${s1Token}`)).status, 403);
    assert.equal((await request(app).get('/api/staff/advisories').set('Authorization', `Bearer ${s1Token}`)).status, 403);
    assert.equal((await request(app).get('/api/staff/content').set('Authorization', `Bearer ${s1Token}`)).status, 403);
    assert.equal((await request(app).get('/api/staff/activity').set('Authorization', `Bearer ${s1Token}`)).status, 403);

    // Staff 2: review_issues ONLY (can handle station_issue, forbidden on general feedback & advisory publishing)
    const s2 = await request(app)
      .post('/api/admin/staff')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: 'Issue Staff',
        email: 'issue.staff@breathewise.test',
        password: 'Password123',
        permissions: ['review_issues', 'draft_advisories'],
      });
    assert.equal(s2.status, 201);
    const s2Token = (
      await request(app).post('/api/auth/login').send({
        email: 'issue.staff@breathewise.test',
        password: 'Password123',
      })
    ).body.data.token;

    const genFb = await Feedback.create({
      type: 'feedback',
      category: 'ui',
      message: 'General feedback item for permission boundary check.',
    });
    const stIssue = await Feedback.create({
      type: 'station_issue',
      category: 'sensor',
      stationId: 'cpcb:delhi-test',
      message: 'Station sensor reading offline.',
    });

    assert.equal((await request(app).get('/api/staff/station-issues').set('Authorization', `Bearer ${s2Token}`)).status, 200);
    assert.equal(
      (await request(app).put(`/api/staff/feedback/${stIssue._id}`).set('Authorization', `Bearer ${s2Token}`).send({ status: 'in_review' })).status,
      200
    );
    assert.equal(
      (await request(app).put(`/api/staff/feedback/${genFb._id}`).set('Authorization', `Bearer ${s2Token}`).send({ status: 'resolved' })).status,
      403
    );

    const draftAdv = await request(app)
      .post('/api/staff/advisories')
      .set('Authorization', `Bearer ${s2Token}`)
      .send({
        title: 'Smog Draft Bulletin',
        description: 'Draft advisory text exceeding ten characters cleanly.',
        locationScope: 'Delhi',
        sourceReference: 'CPCB',
      });
    assert.equal(draftAdv.status, 201);

    const publishDenied = await request(app)
      .put(`/api/staff/advisories/${draftAdv.body.data.advisory._id}`)
      .set('Authorization', `Bearer ${s2Token}`)
      .send({ reviewStatus: 'approved' });
    assert.equal(publishDenied.status, 403);

    // Reject assigning 'all' permission to staff role
    const badPerm = await request(app)
      .post('/api/admin/staff')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: 'Bad Perm Staff',
        email: 'badperm@breathewise.test',
        password: 'Password123',
        permissions: ['all'],
      });
    assert.equal(badPerm.status, 400);
  });

  it('25. Safe Refund workflow: blocks without gateway, honors pending Razorpay status, reconciles webhook & supports partial refunds', async () => {
    const buyer = await request(app).post('/api/auth/register').send({
      name: 'Refund Test User',
      email: 'refund.tester@breathewise.test',
      password: 'Password123',
      confirmPassword: 'Password123',
      acceptTerms: true,
    });
    const buyerToken = buyer.body.data.token;
    const buyerId = buyer.body.data.user.id;
    const buyerDoc = await User.findById(buyerId);
    const plan = await Plan.findOne({ slug: 'plus-monthly' });

    const order = await Order.create({
      userId: buyerId,
      planId: plan._id,
      planSnapshot: {
        name: plan.name,
        slug: plan.slug,
        tier: plan.tier,
        interval: plan.interval,
        durationDays: plan.durationDays,
        baseAmountPaise: plan.amountPaise,
      },
      internalOrderId: 'BWO-REFUND-001',
      razorpayOrderId: 'order_rzp_refund_001',
      amountPaise: plan.amountPaise,
      currency: 'INR',
      status: 'created',
    });

    const fulfilled = await fulfillCapturedPayment({
      order,
      user: buyerDoc,
      razorpayPaymentId: 'pay_rzp_refund_001',
      razorpayOrderId: 'order_rzp_refund_001',
      paymentMethodType: 'upi',
    });

    // Request partial refund of 10000 paise
    const reqRef = await request(app)
      .post('/api/refunds/request')
      .set('Authorization', `Bearer ${buyerToken}`)
      .send({
        paymentId: fulfilled.payment._id,
        amountPaise: 10000,
        reason: 'Testing partial refund safety flow',
      });
    assert.equal(reqRef.status, 201);
    const refundId = reqRef.body.data.refund._id;

    // 1. Without Razorpay credentials configured -> MUST fail 503 & keep payment captured!
    env.razorpayKeyId = '';
    env.razorpayKeySecret = '';
    setRazorpayClientOverride(null);

    const noGatewayRes = await request(app)
      .post(`/api/admin/refunds/${refundId}/process`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ action: 'approve_and_refund', confirmGatewayRefund: true });
    assert.equal(noGatewayRes.status, 503);
    assert.equal(noGatewayRes.body.error.code, 'RAZORPAY_NOT_CONFIGURED');

    const unchangedPayment = await Payment.findById(fulfilled.payment._id);
    assert.equal(unchangedPayment.paymentStatus, 'captured');
    const unchangedRefund = await Refund.findById(refundId);
    assert.equal(unchangedRefund.status, 'requested');

    // 2. With Razorpay returning pending refund -> stays 'approved' / gatewayStatus: 'pending' (HTTP 202), NOT 'processed'
    env.razorpayKeyId = 'rzp_test_refund123';
    env.razorpayKeySecret = 'rzp_secret_refund123';
    env.razorpayWebhookSecret = 'rzp_wh_refund123';
    setRazorpayClientOverride({
      payments: {
        refund: async () => ({ id: 'rfnd_pending_001', status: 'pending' }),
      },
      refunds: {
        fetch: async () => ({ id: 'rfnd_pending_001', status: 'pending' }),
      },
    });

    const pendingRes = await request(app)
      .post(`/api/admin/refunds/${refundId}/process`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ action: 'approve_and_refund', confirmGatewayRefund: true });
    assert.equal(pendingRes.status, 202);
    assert.equal(pendingRes.body.pending, true);
    assert.equal(pendingRes.body.data.refund.gatewayStatus, 'pending');
    assert.equal(pendingRes.body.data.refund.razorpayRefundId, 'rfnd_pending_001');

    // Payment still captured until gateway confirms refund.processed!
    assert.equal((await Payment.findById(fulfilled.payment._id)).paymentStatus, 'captured');

    // 3. refund.processed webhook finalizes partial refund without cancelling subscription!
    const whPayload = JSON.stringify({
      event: 'refund.processed',
      payload: { refund: { entity: { id: 'rfnd_pending_001', status: 'processed' } } },
    });
    const whSig = computeHmacSha256(whPayload, env.razorpayWebhookSecret);
    const whRes = await request(app)
      .post('/api/webhooks/razorpay')
      .set('Content-Type', 'application/json')
      .set('x-razorpay-signature', whSig)
      .set('x-razorpay-event-id', 'evt_rfnd_proc_001')
      .send(whPayload);
    assert.equal(whRes.status, 200);
    assert.equal(whRes.body.status, 'processed');

    const finalRefund = await Refund.findById(refundId);
    assert.equal(finalRefund.status, 'processed');
    assert.equal(finalRefund.refundType, 'partial');

    const partialPayment = await Payment.findById(fulfilled.payment._id);
    assert.equal(partialPayment.paymentStatus, 'partially_refunded');
    assert.equal(partialPayment.refundedAmountPaise, 10000);

    const partialInvoice = await Invoice.findById(fulfilled.invoice._id);
    assert.equal(partialInvoice.invoiceStatus, 'partially_refunded');

    const subStillActive = await Subscription.findById(fulfilled.subscription._id);
    assert.equal(subStillActive.status, 'active');

    // Excessive refund request (> remaining 19900 paise) is rejected
    const excessReq = await request(app)
      .post('/api/refunds/request')
      .set('Authorization', `Bearer ${buyerToken}`)
      .send({ paymentId: fulfilled.payment._id, amountPaise: 25000, reason: 'Too much refund' });
    assert.equal(excessReq.status, 400);
    assert.equal(excessReq.body.error.code, 'INVALID_REFUND_AMOUNT');
  });

  it('26. OpenAQ pagination/rate-limit, CPCB IST timestamps & invalid metric filtering, and Gemini malformed/429 fallback', async () => {
    const origGet = axios.get;
    clearOpenAqCache();

    // Verify IST timestamp parsing (+05:30)
    const istParsed = parseCpcbTimestamp('27-11-2026 17:00:00');
    assert.equal(istParsed.toISOString(), '2026-11-27T11:30:00.000Z');

    // Test OpenAQ pagination finding Bengaluru on Page 2 while filtering invalid negative value
    env.openaqApiKey = 'test_openaq_paginated';
    axios.get = async (url, cfg) => {
      if (url.endsWith('/locations')) {
        if (cfg.params.page === 1) {
          return {
            data: {
              results: Array.from({ length: 100 }, (_, i) => ({
                id: 1000 + i,
                name: `OtherCity ${i}`,
                locality: 'Mumbai',
                country: { code: 'IN', name: 'India' },
              })),
            },
          };
        }
        return {
          data: {
            results: [
              {
                id: 2222,
                name: 'Hebbal Page 2 Station',
                locality: 'Bengaluru',
                country: { code: 'IN', name: 'India' },
                coordinates: { latitude: 13.035, longitude: 77.597 },
                datetimeLast: { utc: new Date().toISOString() },
                sensors: [
                  { id: 801, parameter: { name: 'pm25', units: 'µg/m³' } },
                  { id: 802, parameter: { name: 'pm10', units: 'µg/m³' } },
                ],
              },
            ],
          },
        };
      }
      return {
        data: {
          results: [
            { sensorsId: 801, value: 44.5, datetime: { utc: new Date().toISOString() } },
            { sensorsId: 802, value: -99, datetime: { utc: new Date().toISOString() } }, // impossible value
          ],
        },
      };
    };

    const page2Res = await fetchOpenAqLocations({ city: 'Bengaluru', limit: 100, maxPages: 3 });
    assert.equal(page2Res.stations.length, 1);
    assert.equal(page2Res.stations[0].name, 'Hebbal Page 2 Station');
    assert.equal(page2Res.measurements[0].pollutants.length, 1); // negative PM10 rejected
    assert.equal(page2Res.measurements[0].dataQualityStatus, 'partial');
    assert.equal(page2Res.measurements[0].officialAqi, null);

    // Test CPCB impossible AQI + rate limit handling
    env.dataGovInApiKey = 'test_cpcb_validation';
    axios.get = async () => ({
      data: {
        total: 1,
        records: [
          {
            station: 'Invalid AQI Station',
            city: 'Delhi',
            state: 'Delhi',
            last_update: '27-11-2026 17:00:00',
            aqi: '5000', // impossible AQI > 999
            pollutant_id: 'PM2.5',
            pollutant_avg: '-10', // impossible negative concentration
          },
        ],
      },
    });
    const badCpcb = await fetchCpcbObservations({ city: 'Delhi' });
    assert.equal(badCpcb.stations.length, 1);
    assert.equal(badCpcb.stations[0].lastMeasurementAt, null);
    assert.equal(
      badCpcb.measurements.length,
      0,
      'Stations with only metadata or impossible/invalid metrics must not emit fake measurements'
    );

    axios.get = async () => {
      const err = new Error('Too Many Requests');
      err.response = { status: 429 };
      throw err;
    };
    const rateLimited = await fetchCpcbObservations({ city: 'Delhi' });
    assert.match(rateLimited.error, /rate limit/i);

    axios.get = origGet;
    env.openaqApiKey = '';
    env.dataGovInApiKey = '';

    // Gemini valid JSON + malformed JSON + 429 fallback
    env.geminiApiKey = 'mock_gemini_key';
    setGeminiClientOverride({
      models: {
        generateContent: async () => ({
          text: JSON.stringify({
            summary: 'Moderate particulate conditions observed.',
            location: 'Delhi',
            dataUsed: ['Official AQI: 140 (Moderate)'],
            dataTimestamp: new Date().toISOString(),
            dataLimitations: [],
            recommendations: ['Limit strenuous traffic-side jogging.'],
            reasoning: ['AQI is 140.'],
            indoorGuidance: ['Ventilate kitchen while cooking.'],
            alternativeActivities: ['Indoor stretching.'],
            sources: ['CPCB'],
            disclaimer: 'Not medical advice.',
          }),
        }),
      },
    });
    const goodAi = await generateCopilotResponse({
      userMessage: 'Is jogging safe?',
      locationLabel: 'Delhi',
      measurement: {
        provider: 'cpcb',
        stationName: 'Test Station',
        city: 'Delhi',
        officialAqi: 140,
        pollutants: [],
        measurementTime: new Date(),
        freshness: 'Fresh',
        attribution: 'CPCB',
      },
    });
    assert.equal(goodAi.fallbackUsed, false);
    assert.match(goodAi.summary, /Moderate/i);

    setGeminiClientOverride({
      models: {
        generateContent: async () => ({ text: 'not-valid-json{{{' }),
      },
    });
    const malformedAi = await generateCopilotResponse({
      userMessage: 'Help',
      locationLabel: 'Delhi',
      measurement: null,
    });
    assert.equal(malformedAi.fallbackUsed, true);
    assert.ok(malformedAi.dataLimitations.some((d) => /unexpected output format/i.test(d)));

    setGeminiClientOverride({
      models: {
        generateContent: async () => {
          const e = new Error('Quota exceeded');
          e.status = 429;
          throw e;
        },
      },
    });
    const rateLimitAi = await generateCopilotResponse({
      userMessage: 'Help',
      locationLabel: 'Delhi',
      measurement: null,
    });
    assert.equal(rateLimitAi.fallbackUsed, true);
    assert.ok(rateLimitAi.dataLimitations.some((d) => /rate limit/i.test(d)));

    env.geminiApiKey = '';
    setGeminiClientOverride(null);
  });

  it('27. Production static serving serves frontend/dist SPA deep links while preserving JSON 404 on /api', async () => {
    const distIndex = path.resolve(__dirname, '../../frontend/dist/index.html');
    assert.equal(
      fs.existsSync(distIndex),
      true,
      'frontend/dist/index.html must exist (run npm run build before running readiness suite)'
    );

    for (const spaPath of ['/', '/air-quality', '/dashboard', '/staff/dashboard', '/admin/dashboard', '/pricing']) {
      const res = await request(app).get(spaPath);
      assert.equal(res.status, 200, `Expected 200 HTML for ${spaPath}`);
      assert.match(res.headers['content-type'] || '', /text\/html/i);
    }

    const apiMissing = await request(app).get('/api/unknown-route-check');
    assert.equal(apiMissing.status, 404);
    assert.match(apiMissing.headers['content-type'] || '', /application\/json/i);
  });

  it('28. Open-Meteo adapter marks Modelled Atmospheric Estimates, preserves units/timestamps, and never fakes official CPCB AQI', async () => {
    const origGet = axios.get;
    axios.get = async () => ({
      data: {
        latitude: 23.300003,
        longitude: 77.399994,
        elevation: 495,
        current_units: {
          pm2_5: 'μg/m³',
          pm10: 'μg/m³',
          nitrogen_dioxide: 'μg/m³',
          sulphur_dioxide: 'μg/m³',
          carbon_monoxide: 'μg/m³',
          ozone: 'μg/m³',
        },
        current: {
          time: '2026-11-27T18:00',
          pm2_5: 30.2,
          pm10: 31.2,
          nitrogen_dioxide: 10.3,
          sulphur_dioxide: 5.4,
          carbon_monoxide: 324,
          ozone: 66,
        },
        hourly_units: { pm2_5: 'μg/m³', pm10: 'μg/m³' },
        hourly: { time: [], pm2_5: [], pm10: [] },
      },
    });

    const meteo = await fetchOpenMeteoAirObservations({ city: 'Bhopal' });
    axios.get = origGet;

    assert.equal(meteo.stations.length, 1);
    assert.equal(meteo.stations[0].dataCategory, 'modelled_atmospheric_estimate');
    assert.match(meteo.stations[0].modelType, /CAMS/i);
    assert.match(meteo.stations[0].spatialResolution, /45 km/i);
    assert.equal(meteo.measurements[0].officialAqi, null);
    assert.equal(meteo.measurements[0].aqiCategory, 'Unavailable');
    assert.equal(meteo.measurements[0].measurementStatus, 'modelled_forecast');
    assert.equal(meteo.measurements[0].pollutants[0].unit, 'μg/m³');
    assert.ok(meteo.measurements[0].forecastValidTime instanceof Date);
    assert.ok(meteo.measurements[0].fetchTime instanceof Date);
  });

  it('29. OpenAQ & freshness audit: preserves ppm/ppb/µg/m³/missing units, precision, deduplication, stale status, and missing provider metadata', async () => {
    // 1. Float precision helper preserves accuracy without trailing IEEE-754 artifacts
    assert.equal(formatPollutantValue(0.023399999999999997), 0.0234);
    assert.equal(formatPollutantValue(0.06659999999999999), 0.0666);
    assert.equal(formatPollutantValue(1.2), 1.2);
    assert.equal(formatPollutantValue(20.6), 20.6);

    // 2. Freshness details distinguish Fresh / Delayed / Stale / Unavailable and model recency
    const freshCheck = computeFreshnessDetails(new Date(Date.now() - 20 * 60 * 1000));
    assert.equal(freshCheck.status, 'Fresh');
    assert.match(freshCheck.reason, /within/i);

    const delayedCheck = computeFreshnessDetails(new Date(Date.now() - 200 * 60 * 1000));
    assert.equal(delayedCheck.status, 'Delayed');
    assert.match(delayedCheck.reason, /exceeds/i);

    const staleCheck = computeFreshnessDetails(new Date(Date.now() - 600 * 60 * 1000));
    assert.equal(staleCheck.status, 'Stale');
    assert.match(staleCheck.reason, /exceeds.*Delayed threshold/i);

    const unavailableCheck = computeFreshnessDetails(null);
    assert.equal(unavailableCheck.status, 'Unavailable');

    const modelRecency = computeFreshnessDetails(new Date(Date.now() - 20 * 60 * 1000), {}, { isModelled: true });
    assert.equal(modelRecency.status, 'Fresh');
    assert.match(modelRecency.reason, /Model output valid time/i);

    const forecastAhead = computeFreshnessDetails(new Date(Date.now() + 20 * 60 * 1000), {}, { isModelled: true });
    assert.equal(forecastAhead.status, 'Fresh');
    assert.match(forecastAhead.reason, /Forecast step/i);

    // Custom configurable delayed and stale thresholds override defaults cleanly
    const customFresh = computeFreshnessDetails(new Date(Date.now() - 45 * 60 * 1000), {
      freshMinutes: 30,
      delayedMinutes: 120,
      staleMinutes: 240,
    });
    assert.equal(customFresh.status, 'Delayed');
    assert.equal(customFresh.thresholds.freshMinutes, 30);
    assert.equal(customFresh.thresholds.delayedMinutes, 120);
    assert.equal(customFresh.thresholds.staleMinutes, 240);

    // 3. OpenAQ missing key returns graceful unconfigured result without throwing
    const prevKey = env.openaqApiKey;
    env.openaqApiKey = '';
    const unconfigured = await fetchOpenAqLocations({ city: 'Bhopal' });
    assert.equal(unconfigured.configured, false);
    assert.equal(unconfigured.stations.length, 0);

    // 4. Mock OpenAQ location + latest sensors with mixed units (ppm, ppb, µg/m³, missing unit),
    // invalid values, duplicate timestamps, stale reading, and missing provider/owner fields
    env.openaqApiKey = 'mock-openaq-key';
    clearOpenAqCache();
    const staleUtc = new Date(Date.now() - 9 * 60 * 60 * 1000).toISOString();
    const origGet = axios.get;
    axios.get = async (url) => {
      if (url.includes('/locations/10913/latest')) {
        return {
          data: {
            results: [
              { sensorsId: 12236016, value: 1.31, datetime: { utc: staleUtc, local: '2026-11-27T18:00:00+05:30' } },
              { sensorsId: 14340959, value: 0.023399999999999997, datetime: { utc: staleUtc, local: '2026-11-27T18:00:00+05:30' } },
              { sensorsId: 14340960, value: 0.45, datetime: { utc: staleUtc, local: '2026-11-27T18:00:00+05:30' } },
              { sensorsId: 14340961, value: 28.4, datetime: { utc: staleUtc, local: '2026-11-27T18:00:00+05:30' } },
              { sensorsId: 14340962, value: -5, datetime: { utc: staleUtc } }, // Invalid negative reading
              { sensorsId: 14340963, value: 15.2, datetime: { utc: staleUtc } }, // Missing unit metadata
              { sensorsId: 14340964, value: 999, datetime: { utc: staleUtc } }, // Duplicate parameter
              { sensorsId: 14340961, value: 99.9, datetime: { utc: staleUtc } }, // Duplicate sensor reading
            ],
          },
        };
      }
      if (url.includes('/locations')) {
        return {
          data: {
            results: [
              {
                id: 10913,
                name: 'T T Nagar, Bhopal - Mocked',
                locality: 'Bhopal',
                country: { code: 'IN' },
                coordinates: { latitude: 23.2335, longitude: 77.4006 },
                owner: null, // Missing owner metadata
                provider: null, // Missing provider metadata
                datetimeLast: { utc: staleUtc, local: '2026-11-27T18:00:00+05:30' },
                sensors: [
                  { id: 12236016, parameter: { name: 'co', displayName: 'CO', units: 'ppm' } },
                  { id: 14340959, parameter: { name: 'nox', displayName: 'NOx', units: 'ppb' } },
                  { id: 14340960, parameter: { name: 'o3', displayName: 'O3', units: 'ppm' } },
                  { id: 14340961, parameter: { name: 'pm25', displayName: 'PM2.5', units: 'µg/m³' } },
                  { id: 14340962, parameter: { name: 'pm10', displayName: 'PM10', units: 'µg/m³' } },
                  { id: 14340963, parameter: { name: 'so2', displayName: 'SO2', units: '' } },
                ],
              },
            ],
          },
        };
      }
      throw new Error(`Unexpected URL in mock: ${url}`);
    };

    try {
      const openaq = await fetchOpenAqLocations({ city: 'Bhopal' });
      assert.equal(openaq.stations.length, 1);
      assert.equal(openaq.measurements.length, 1);

      const st = openaq.stations[0];
      const meas = openaq.measurements[0];
      assert.equal(st.locationId, '10913');
      assert.equal(st.upstreamProviderName, '');
      assert.equal(st.stationOwnerName, '');
      assert.match(st.attribution, /OpenAQ API v3/);
      assert.equal(meas.freshness, 'Stale');
      assert.equal(meas.officialAqi, null);
      assert.equal(meas.aqiCategory, 'Unavailable');
      assert.equal(meas.measurementTimeLocal, '2026-11-27T18:00:00+05:30');

      const co = meas.pollutants.find((p) => p.pollutant === 'CO');
      const nox = meas.pollutants.find((p) => p.pollutant === 'NOX');
      const pm25 = meas.pollutants.find((p) => p.pollutant === 'PM2.5');
      const so2 = meas.pollutants.find((p) => p.pollutant === 'SO2');
      const pm10 = meas.pollutants.find((p) => p.pollutant === 'PM10');

      assert.equal(co.unit, 'ppm', 'Must preserve ppm rather than relabeling to ppb');
      assert.equal(co.originalUnit, 'ppm');
      assert.equal(co.sensorId, '12236016');

      assert.equal(nox.value, 0.0234, 'Must clean IEEE-754 float artifact');
      assert.equal(nox.originalValue, 0.023399999999999997);
      assert.equal(nox.unit, 'ppb');

      assert.equal(pm25.value, 28.4, 'Duplicate sensorId keeps first valid reading cleanly');
      assert.equal(pm25.unit, 'µg/m³');

      assert.equal(
        so2.unit,
        'Unit not provided by source',
        'Missing unit metadata must not guess µg/m³'
      );
      assert.equal(pm10, undefined, 'Invalid negative measurement (-5) must be excluded');

      // 5. Repeated searchAirQuality deduplicates station measurements in MongoDB
      axios.get = async (url) => {
        if (url.includes('/locations/10913/latest')) {
          return {
            data: {
              results: [
                { sensorsId: 12236016, value: 1.31, datetime: { utc: staleUtc, local: '2026-11-27T18:00:00+05:30' } },
              ],
            },
          };
        }
        if (url.includes('/locations')) {
          return {
            data: {
              results: [
                {
                  id: 10913,
                  name: 'T T Nagar, Bhopal - Mocked',
                  locality: 'Bhopal',
                  country: { code: 'IN' },
                  coordinates: { latitude: 23.2335, longitude: 77.4006 },
                  sensors: [{ id: 12236016, parameter: { name: 'co', displayName: 'CO', units: 'ppm' } }],
                },
              ],
            },
          };
        }
        if (url.includes('open-meteo.com')) {
          return {
            data: {
              latitude: 23.3,
              longitude: 77.4,
              elevation: 495,
              current_units: { pm2_5: 'μg/m³' },
              current: { time: '2026-11-27T18:00', pm2_5: 30.2 },
              hourly_units: { pm2_5: 'μg/m³' },
              hourly: { time: [], pm2_5: [] },
            },
          };
        }
        throw new Error(`Unexpected URL: ${url}`);
      };

      await searchAirQuality({ city: 'Bhopal', forceRefresh: true });
      await searchAirQuality({ city: 'Bhopal', forceRefresh: true });
      const storedDocs = await AirQualityMeasurement.find({
        stationKey: 'openaq:10913',
        measurementTime: new Date(staleUtc),
      }).lean();
      assert.equal(storedDocs.length, 1, 'Duplicate records at same stationKey + measurementTime must deduplicate');
      assert.equal(storedDocs[0].pollutants[0].sensorId, '12236016');
      assert.equal(storedDocs[0].pollutants[0].originalUnit, 'ppm');
      assert.equal(storedDocs[0].pollutants[0].unitConverted, false);
    } finally {
      axios.get = origGet;
      env.openaqApiKey = prevKey;
      clearOpenAqCache();
      await AirQualityMeasurement.deleteMany({ stationKey: 'openaq:10913' });
      await MonitoringStation.deleteMany({ stationKey: 'openaq:10913' });
    }
  });

  it('30. CPCB data.gov.in live schema: min/max/avg parsing, pagination, metadata-only exclusion, missing AQI, and source freshness thresholds', async () => {
    const prevKey = env.dataGovInApiKey;
    const origGet = axios.get;
    env.dataGovInApiKey = 'mock-cpcb-key';

    const requestedOffsets = [];
    const recentIstDate = new Date(Date.now() - 105 * 60 * 1000);
    const istParts = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Kolkata',
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    })
      .formatToParts(recentIstDate)
      .reduce((acc, p) => ({ ...acc, [p.type]: p.value }), {});
    const istStamp = `${istParts.day}-${istParts.month}-${istParts.year} ${istParts.hour}:${istParts.minute}:${istParts.second}`;

    // Page 1 returns 2 Bhopal stations (1 with real PM2.5 + CO avg/min/max, 1 with NA only);
    // Page 2 returns 3rd Bhopal station (T T Nagar) after pagination
    axios.get = async (_url, { params }) => {
      assert.equal(params['filters[state]'], 'Madhya Pradesh', 'Underscore state filter must normalize');
      requestedOffsets.push(params.offset);
      if (params.offset === 0) {
        return {
          data: {
            total: 4,
            field: [{ id: 'min_value' }, { id: 'max_value' }, { id: 'avg_value' }],
            records: [
              {
                country: 'India',
                state: 'Madhya Pradesh',
                city: 'Bhopal',
                station: 'Idgah Hills, Bhopal - MPPCB',
                last_update: istStamp,
                latitude: '23.264759',
                longitude: '77.381568',
                pollutant_id: 'PM2.5',
                min_value: '70',
                max_value: '304',
                avg_value: '146',
              },
              {
                country: 'India',
                state: 'Madhya Pradesh',
                city: 'Bhopal',
                station: 'Metadata Only Station - MPPCB',
                last_update: istStamp,
                latitude: '23.20',
                longitude: '77.40',
                pollutant_id: 'PM2.5',
                min_value: 'NA',
                max_value: 'NA',
                avg_value: 'NA',
              },
            ],
          },
        };
      }
      return {
        data: {
          total: 4,
          records: [
            {
              country: 'India',
              state: 'Madhya Pradesh',
              city: 'Bhopal',
              station: 'Paryavaran Parisar, Bhopal - MPPCB',
              last_update: istStamp,
              latitude: '23.210494',
              longitude: '77.425409',
              pollutant_id: 'CO',
              min_value: '51',
              max_value: '137',
              avg_value: '102',
            },
            {
              country: 'India',
              state: 'Madhya Pradesh',
              city: 'Bhopal',
              station: 'T T Nagar, Bhopal - MPPCB',
              last_update: istStamp,
              latitude: '23.233584',
              longitude: '77.400574',
              pollutant_id: 'OZONE',
              min_value: '35',
              max_value: '116',
              avg_value: '73',
            },
          ],
        },
      };
    };

    try {
      const cpcb = await fetchCpcbObservations({
        city: 'Bhopal',
        state: 'Madhya_Pradesh',
        limit: 2,
        maxPages: 5,
      });

      assert.deepEqual(requestedOffsets, [0, 2], 'CPCB adapter must paginate when total > limit');
      assert.equal(cpcb.pagesFetched, 2);
      assert.equal(cpcb.stations.length, 4);
      // Metadata Only Station must NOT produce a measurement entry
      assert.equal(cpcb.measurements.length, 3);

      const idgah = cpcb.measurements.find((m) => m.stationName.includes('Idgah Hills'));
      assert.ok(idgah);
      assert.equal(idgah.country, 'India');
      assert.equal(idgah.state, 'Madhya Pradesh');
      assert.equal(idgah.coordinates.latitude, 23.264759);
      assert.equal(idgah.coordinates.longitude, 77.381568);
      assert.equal(idgah.officialAqi, null, 'Must not invent official AQI when absent in API');
      assert.equal(idgah.aqiCategory, 'Unavailable');
      assert.equal(idgah.pollutants[0].avg, 146);
      assert.equal(idgah.pollutants[0].min, 70);
      assert.equal(idgah.pollutants[0].max, 304);
      assert.equal(idgah.pollutants[0].unit, 'Unit not provided by source');
      assert.ok(
        idgah.qualityFlags.some((f) => /omitted by CPCB/i.test(f)),
        'Omitted unit metadata must be flagged clearly'
      );
      assert.equal(
        idgah.freshness,
        'Fresh',
        'Source-specific CPCB Fresh threshold (120 min) treats 105-min reading as Fresh'
      );

      // Abnormal / inconsistent bounds (min > avg) must be flagged WITHOUT silently altering values
      axios.get = async () => ({
        data: {
          total: 2,
          records: [
            {
              country: 'India',
              state: 'Madhya Pradesh',
              city: 'Bhopal',
              station: 'Anomaly Flag Station - MPPCB',
              last_update: istStamp,
              pollutant_id: 'PM10',
              min_value: '200',
              max_value: '180',
              avg_value: '150',
            },
            {
              country: 'India',
              state: 'Madhya Pradesh',
              city: 'Bhopal',
              station: 'Anomaly Flag Station - MPPCB',
              last_update: istStamp,
              pollutant_id: 'PM2.5',
              min_value: '10',
              max_value: '20',
              avg_value: 'NA',
            },
          ],
        },
      });
      const flagged = await fetchCpcbObservations({ city: 'Bhopal' });
      const flaggedPm10 = flagged.measurements[0].pollutants.find((p) => p.pollutant === 'PM10');
      assert.equal(flaggedPm10.min, 200, 'Must preserve raw min without silently editing');
      assert.equal(flaggedPm10.avg, 150, 'Must preserve raw avg without silently editing');
      assert.equal(flaggedPm10.max, 180, 'Must preserve raw max without silently editing');
      assert.match(flaggedPm10.qualityFlag, /Inconsistent bounds/i);
      assert.ok(flagged.measurements[0].qualityFlags.some((f) => /Missing avg_value for PM2\.5/i.test(f)));

      // Same 105-min age on OpenAQ source-specific threshold (90 min) classifies as Delayed
      const openaqFreshCheck = computeFreshnessDetails(recentIstDate, {}, { provider: 'openaq' });
      assert.equal(openaqFreshCheck.status, 'Delayed');

      const tt = cpcb.measurements.find((m) => m.stationName.includes('T T Nagar'));
      assert.equal(tt.pollutants[0].pollutant, 'O3');
      assert.equal(tt.pollutants[0].avg, 73);

      // Invalid API payload (missing records array) returns clear error and empty arrays (no mock fallback)
      axios.get = async () => ({ data: { status: 'error', message: 'Upstream malformed' } });
      const badSchema = await fetchCpcbObservations({ city: 'Bhopal' });
      assert.equal(badSchema.stations.length, 0);
      assert.equal(badSchema.measurements.length, 0);
      assert.match(badSchema.error, /Unexpected CPCB schema/i);
    } finally {
      axios.get = origGet;
      env.dataGovInApiKey = prevKey;
    }
  });

  it('31. Unit registry & Official CPCB NAQI calculator: verifies units, breakpoints, sub-indices, dominant pollutant, and sufficiency rules', async () => {
    // 1. Unit registry never assumes unit solely from pollutant name and never guesses conversion
    const missingUnit = validateAndNormalizeUnit({ provider: 'cpcb', pollutant: 'PM2.5', sourceUnit: '' });
    assert.equal(missingUnit.unit, 'Unit not provided by source');
    assert.equal(missingUnit.unitVerified, false);
    assert.equal(missingUnit.unitConverted, false);
    assert.equal(missingUnit.cpcbConcentrationCompatible, false);

    const openaqPpb = validateAndNormalizeUnit({
      provider: 'openaq',
      pollutant: 'CO',
      sourceUnit: 'ppb',
      rawValue: 1.31,
    });
    assert.equal(openaqPpb.unit, 'ppb');
    assert.equal(openaqPpb.unitVerified, true);
    assert.equal(openaqPpb.unitConverted, false);
    assert.equal(openaqPpb.cpcbConcentrationCompatible, false);
    assert.match(openaqPpb.qualityFlag, /scale unverified/i);

    const openMeteoMass = validateAndNormalizeUnit({
      provider: 'open-meteo',
      pollutant: 'PM2.5',
      sourceUnit: 'μg/m³',
      rawValue: 29.3,
    });
    assert.equal(openMeteoMass.unit, 'μg/m³');
    assert.equal(openMeteoMass.unitVerified, true);
    assert.equal(openMeteoMass.cpcbConcentrationCompatible, true);

    // 2. Official CPCB NAQI worked example breakpoints: PM2.5=75 (149), NO2=70 (87), SO2=25 (31) -> AQI 149 Moderate
    assert.equal(computePollutantSubIndex('PM2.5', 75, 'µg/m³'), 149);
    assert.equal(computePollutantSubIndex('NO2', 70, 'µg/m³'), 87);
    assert.equal(computePollutantSubIndex('SO2', 25, 'µg/m³'), 31);
    assert.equal(computePollutantSubIndex('CO', 1.5, 'mg/m³'), 73);

    const calcValid = calculateCpcbNaqi(
      [
        { pollutant: 'PM2.5', avg: 75, unit: 'µg/m³' },
        { pollutant: 'NO2', avg: 70, unit: 'µg/m³' },
        { pollutant: 'SO2', avg: 25, unit: 'µg/m³' },
      ],
      { averagingVerified: true, dataSource: 'CPCB Ground Station' }
    );
    assert.equal(calcValid.aqiSourceType, 'calculated_cpcb_methodology');
    assert.equal(calcValid.aqiValue, 149);
    assert.equal(calcValid.aqiCategory, 'Moderate');
    assert.equal(calcValid.dominantPollutant, 'PM2.5');
    assert.equal(calcValid.subIndices.length, 3);

    // 3. Sufficiency rules reject <3 pollutants, missing PM2.5/PM10, unverified units, or unverified averaging
    const insufficientCount = calculateCpcbNaqi(
      [
        { pollutant: 'PM2.5', avg: 75, unit: 'µg/m³' },
        { pollutant: 'NO2', avg: 70, unit: 'µg/m³' },
      ],
      { averagingVerified: true }
    );
    assert.equal(insufficientCount.aqiSourceType, 'unavailable');
    assert.equal(insufficientCount.aqiValue, null);
    assert.match(insufficientCount.sufficiencyReason, /insufficient valid pollutant data/i);

    const missingParticulate = calculateCpcbNaqi(
      [
        { pollutant: 'NO2', avg: 70, unit: 'µg/m³' },
        { pollutant: 'SO2', avg: 25, unit: 'µg/m³' },
        { pollutant: 'O3', avg: 60, unit: 'µg/m³' },
      ],
      { averagingVerified: true }
    );
    assert.equal(missingParticulate.aqiSourceType, 'unavailable');

    // OpenAQ & Open-Meteo must NEVER yield calculated official CPCB AQI
    const meteoAqi = resolveAqiResult({
      officialAqi: null,
      pollutants: [
        { pollutant: 'PM2.5', avg: 75, unit: 'µg/m³' },
        { pollutant: 'NO2', avg: 70, unit: 'µg/m³' },
        { pollutant: 'SO2', avg: 25, unit: 'µg/m³' },
      ],
      provider: 'open-meteo',
    });
    assert.equal(meteoAqi.aqiSourceType, 'unavailable');
    assert.equal(meteoAqi.aqiValue, null);
  });

  it('32. Gemini AI validated context & safety rules, Open-Meteo error fallback, and ApiSyncLog persistence', async () => {
    // 1. Open-Meteo failure returns clean error and zero fabricated values
    const origGet = axios.get;
    axios.get = async () => {
      throw new Error('Open-Meteo service unavailable (503)');
    };
    const meteoErr = await fetchOpenMeteoAirObservations({ city: 'Bhopal' });
    axios.get = origGet;
    assert.equal(meteoErr.stations.length, 0);
    assert.equal(meteoErr.measurements.length, 0);
    assert.match(meteoErr.error, /unavailable/i);

    // 2. Gemini receives validated source/AQI/freshness/lifestyle context and never fabricates missing AQI
    const prevGeminiKey = env.geminiApiKey;
    env.geminiApiKey = 'mock-gemini-key';
    let capturedPrompt = '';
    setGeminiClientOverride({
      models: {
        generateContent: async ({ contents }) => {
          capturedPrompt = contents;
          return {
            text: JSON.stringify({
              summary: 'Observed data is delayed and AQI is unavailable; avoid heavy traffic exertion.',
              location: 'Bhopal',
              dataUsed: ['OpenAQ Ground Sensor: PM2.5 = 78 µg/m³'],
              dataTimestamp: '2026-11-27T17:00:00.000Z',
              dataLimitations: [],
              recommendations: ['Prefer morning/indoor mobility for children and older adults.'],
              reasoning: ['PM2.5 is elevated at 78 µg/m³ and household includes children.'],
              indoorGuidance: ['Use kitchen exhaust and damp mopping.'],
              alternativeActivities: ['Indoor yoga or stretching.'],
              sources: ['OpenAQ Ground Sensor'],
              disclaimer: 'Not medical advice.',
            }),
          };
        },
      },
    });

    const staleObservedAt = new Date(Date.now() - 8 * 60 * 60 * 1000);
    const aiOut = await generateCopilotResponse({
      userMessage: 'Can my kids play outside?',
      locationLabel: 'Bhopal',
      measurement: {
        provider: 'openaq',
        stationName: 'T T Nagar, Bhopal - MPPCB',
        city: 'Bhopal',
        state: 'Madhya Pradesh',
        officialAqi: null,
        aqiCategory: 'Unavailable',
        pollutants: [{ pollutant: 'PM2.5', value: 78, avg: 78, unit: 'µg/m³', unitVerified: true }],
        measurementTime: staleObservedAt,
        observedAt: staleObservedAt,
        fetchedAt: new Date(),
        freshness: 'Stale',
        attribution: 'OpenAQ API v3',
      },
      familyPref: {
        householdSize: 4,
        childrenPresent: true,
        olderAdultsPresent: true,
        sensitiveGroupPrecautions: true,
        outdoorWorkerPreference: false,
        generalRequirements: 'Toddler outdoor playtime at 5pm',
      },
    });

    env.geminiApiKey = prevGeminiKey;
    setGeminiClientOverride(null);

    assert.equal(aiOut.fallbackUsed, false);
    assert.match(capturedPrompt, /"aqiValue": null/);
    assert.match(capturedPrompt, /"childrenPresent": true/);
    assert.match(capturedPrompt, /"generalRequirements": "Toddler outdoor playtime at 5pm"/);
    assert.match(capturedPrompt, /OpenAQ Ground Sensor/);
    assert.ok(aiOut.dataLimitations.some((d) => /Stale/i.test(d)));
    assert.ok(aiOut.dataLimitations.some((d) => /AQI/i.test(d)));

    // 3. Verify ApiSyncLog writes without errors or credentials via searchAirQuality
    await ApiSyncLog.deleteMany({ city: 'Bhopal-SyncTest' });
    await searchAirQuality({ city: 'Bhopal-SyncTest', refresh: true });
    const logs = await ApiSyncLog.find({ city: 'Bhopal-SyncTest' }).lean();
    assert.ok(logs.length >= 1, 'ApiSyncLog should record provider sync metadata');
    assert.equal(logs.some((l) => /mongodb:\/\/|AIza/i.test(JSON.stringify(l))), false);
    await ApiSyncLog.deleteMany({ city: 'Bhopal-SyncTest' });
  });

  it('33. OpenAQ adapter: empty /latest results produce stations with empty pollutants array and qualityFlags — no silent failure', async () => {
    // Root-cause regression test: previously, when OpenAQ /latest returned empty results[], the
    // isSuspiciousScale variable was removed from scope but still referenced inside conversionNote,
    // causing the entire pollutant loop to throw and produce zero measurements silently.
    // This test verifies the adapter now handles an empty /latest gracefully.

    const origGet = axios.get;
    let callCount = 0;

    axios.get = async (url) => {
      callCount += 1;
      // /locations endpoint returns one station with one PM2.5 sensor
      if (/\/locations$/.test(url) || /\/locations\?/.test(url)) {
        return {
          data: {
            meta: { total: 1 },
            results: [
              {
                id: 99999,
                name: 'TestCity - CPCB',
                locality: 'TestCity',
                country: { code: 'IN', name: 'India' },
                owner: { name: 'CPCB' },
                provider: { name: 'CPCB' },
                coordinates: { latitude: 23.26, longitude: 77.41 },
                datetimeLast: { utc: new Date(Date.now() - 30 * 60000).toISOString(), local: '' },
                sensors: [
                  {
                    id: 88001,
                    parameter: { name: 'pm25', displayName: 'PM2.5', units: 'µg/m³' },
                  },
                ],
              },
            ],
          },
        };
      }
      // /latest returns EMPTY results to simulate no live readings available
      if (/\/locations\/99999\/latest/.test(url)) {
        return { data: { results: [] } };
      }
      return { data: { results: [] } };
    };

    const prevKey = env.openaqApiKey;
    env.openaqApiKey = 'mock-openaq-test-key';
    clearOpenAqCache();

    let result;
    try {
      result = await fetchOpenAqLocations({ city: 'TestCity', country: 'IN' });
    } finally {
      axios.get = origGet;
      env.openaqApiKey = prevKey;
      clearOpenAqCache();
    }

    // Adapter must not throw and must return structured output
    assert.equal(result.error, null, 'fetchOpenAqLocations should not return an error when /latest is empty');
    assert.ok(result.stations.length >= 1, 'Should still return station metadata even with no live readings');

    // Critically: no fabricated measurements should be injected when pollutants is empty
    // (measurements are only pushed when latestTimestamp is valid, which requires a reading time from the data)
    // The station itself is created; a measurement with empty pollutants may or may not be created
    // depending on datetimeLast. Either way, pollutants array must be empty (not filled with fake data).
    for (const m of result.measurements) {
      if (m.stationKey === 'openaq:99999') {
        assert.ok(Array.isArray(m.pollutants), 'pollutants must be an array');
        assert.equal(m.pollutants.length, 0, 'pollutants must be empty when /latest returns no readings');
        assert.ok(m.qualityFlags.length >= 2, 'qualityFlags must explain both AQI unavailability and empty /latest');
        assert.ok(m.qualityFlags.some((f) => /\/latest endpoint returned no active sensor readings/i.test(f)));
      }
    }

    // callCount: at minimum 2 (one locations + one latest per station)
    assert.ok(callCount >= 2, `Expected at least 2 API calls, got ${callCount}`);
  });

  it('34. CAMS Open-Meteo adapter: null/NaN/negative pollutant values are excluded with qualityFlags — no invalid readings passed through', async () => {
    // Test for CAMS Open-Meteo adapter resilience when the API returns null, NaN, or negative values
    // for one or more variables. The adapter must exclude invalid readings and log qualityFlags
    // rather than passing through or crashing.

    const origGet = axios.get;

    axios.get = async (url) => {
      // Geocoding call (resolved from DEFAULT_INDIAN_CITIES for Bhopal, so this may not fire)
      if (/geocoding/.test(url)) {
        return { data: { results: [] } };
      }
      // Open-Meteo air-quality API call with one null, one negative, one NaN, three valid
      if (/air-quality/.test(url)) {
        return {
          data: {
            latitude: 23.3,
            longitude: 77.4,
            elevation: 495,
            current_units: {
              pm2_5: 'μg/m³',
              pm10: 'μg/m³',
              nitrogen_dioxide: 'μg/m³',
              sulphur_dioxide: 'μg/m³',
              carbon_monoxide: 'μg/m³',
              ozone: 'μg/m³',
            },
            hourly_units: { pm2_5: 'μg/m³', pm10: 'μg/m³' },
            current: {
              time: new Date(Date.now() - 30 * 60000).toISOString().replace(/\.\d{3}Z$/, ''),
              interval: 3600,
              pm2_5: null,       // null — must be excluded
              pm10: -5,          // negative — must be excluded
              nitrogen_dioxide: 12.4,   // valid
              sulphur_dioxide: NaN,     // NaN — must be excluded
              carbon_monoxide: 220.1,   // valid
              ozone: 55.3,              // valid
            },
            hourly: { time: [], pm2_5: [], pm10: [] },
          },
        };
      }
      return { data: { results: [] } };
    };

    let result;
    try {
      result = await fetchOpenMeteoAirObservations({ city: 'Bhopal' });
    } finally {
      axios.get = origGet;
    }

    assert.equal(result.error, null, 'adapter must not error when some pollutant values are invalid');
    assert.ok(result.measurements.length >= 1, 'Should produce at least one measurement record');

    const m = result.measurements[0];
    assert.ok(Array.isArray(m.pollutants), 'pollutants must be an array');

    // Valid pollutants: NO2 (12.4), CO (220.1), O3 (55.3)
    const pollutantNames = m.pollutants.map((p) => p.pollutant);
    assert.ok(pollutantNames.includes('NO2'), 'NO2 (valid) must be included');
    assert.ok(pollutantNames.includes('CO'), 'CO (valid) must be included');
    assert.ok(pollutantNames.includes('O3'), 'O3 (valid) must be included');

    // Invalid pollutants: PM2.5 (null), PM10 (negative), SO2 (NaN) — must all be excluded
    assert.ok(!pollutantNames.includes('PM2.5'), 'PM2.5 (null) must be excluded');
    assert.ok(!pollutantNames.includes('PM10'), 'PM10 (negative) must be excluded');
    assert.ok(!pollutantNames.includes('SO2'), 'SO2 (NaN) must be excluded');

    // qualityFlags must document the excluded pollutants
    const flags = m.qualityFlags || [];
    const flagStr = flags.join(' ');
    assert.match(flagStr, /PM2\.5|pm2_5|PM25/i, 'qualityFlags must mention excluded PM2.5');
    assert.match(flagStr, /PM10|pm10/i, 'qualityFlags must mention excluded PM10');
    assert.match(flagStr, /SO2|sulphur/i, 'qualityFlags must mention excluded SO2');

    // Official AQI must still be unavailable — no fake AQI computed
    assert.equal(m.officialAqi, null, 'officialAqi must be null for CAMS modelled data');
    assert.equal(m.aqiCategory, 'Unavailable', 'aqiCategory must be Unavailable for CAMS data');
  });

  it('35. Live vs cached separation, stale observation-vs-fetch freshness, OpenAQ coordinate city matching, and particles/cm³ unit verification', async () => {
    // 1. Verify freshness NEVER uses fetchTime even when fetched just now
    const staleObs = new Date(Date.now() - 10 * 3600000);
    const freshCheckFromOldObs = computeFreshnessDetails(staleObs, {}, { provider: 'cpcb' });
    assert.equal(freshCheckFromOldObs.status, 'Stale');

    // 2. Seed an old orphaned CPCB station + measurement with legacy 'Unit unavailable' string
    const legacyCity = 'TestLiveVsCacheCity';
    const oldStationKey = 'cpcb:testlivevscachecity-retired-station';
    const oldSt = await MonitoringStation.create({
      stationKey: oldStationKey,
      provider: 'cpcb',
      sourceId: 'retired-station',
      name: 'Retired Station',
      city: legacyCity,
      citySlug: 'testlivevscachecity',
      state: 'Madhya Pradesh',
      country: 'India',
      attribution: 'CPCB via data.gov.in',
      lastMeasurementAt: staleObs,
      lastFetchedAt: new Date(),
    });
    await AirQualityMeasurement.create({
      stationRef: oldSt._id,
      stationKey: oldStationKey,
      provider: 'cpcb',
      sourceId: 'retired-station',
      stationName: 'Retired Station',
      city: legacyCity,
      state: 'Madhya Pradesh',
      officialAqi: null,
      aqiCategory: 'Unavailable',
      pollutants: [{ pollutant: 'PM2.5', value: 99, avg: 99, unit: 'Unit unavailable', unitVerified: false }],
      measurementTime: staleObs,
      fetchTime: new Date(),
      observedAt: staleObs,
      fetchedAt: new Date(),
      freshness: 'Fresh', // intentionally wrong stored string — backend must recompute from observationTime!
      attribution: 'CPCB via data.gov.in',
    });

    // Cached lookup (refresh=false) marks dataOrigin='cached_database', normalizes legacy unit string,
    // and recomputes freshness strictly from observationTime ('Stale', NOT stored 'Fresh' or fetchTime!)
    const cachedRes = await searchAirQuality({ city: legacyCity, refresh: false });
    assert.equal(cachedRes.items.length, 1);
    assert.equal(cachedRes.items[0].dataOrigin, 'cached_database');
    assert.equal(cachedRes.items[0].syncMetadata?.cachedStationsCount, undefined);
    assert.equal(cachedRes.syncMetadata.cachedStationsCount, 1);
    assert.equal(cachedRes.items[0].latestMeasurement.freshness, 'Stale');
    assert.equal(cachedRes.items[0].latestMeasurement.pollutants[0].unit, 'Unit not provided by source');

    // 3. When refresh=true and CPCB succeeds with active station only, orphaned retired station is NOT returned as live
    const prevCpcbKey = env.dataGovInApiKey;
    const prevOpenAqKey = env.openaqApiKey;
    env.dataGovInApiKey = 'mock-cpcb-key';
    env.openaqApiKey = 'mock-openaq-key';
    clearOpenAqCache();
    const origGet = axios.get;
    const activeIst = (() => {
      const istMs = Date.now() + 5.5 * 3600000 - 20 * 60000;
      const d = new Date(istMs);
      const pad = (n) => String(n).padStart(2, '0');
      return `${pad(d.getUTCDate())}-${pad(d.getUTCMonth() + 1)}-${d.getUTCFullYear()} ${pad(
        d.getUTCHours()
      )}:${pad(d.getUTCMinutes())}:00`;
    })();

    axios.get = async (url, opts) => {
      if (url.includes('data.gov.in')) {
        return {
          data: {
            total: 1,
            records: [
              {
                country: 'India',
                state: 'Madhya Pradesh',
                city: legacyCity,
                station: `Active Station, ${legacyCity} - MPPCB`,
                last_update: activeIst,
                pollutant_id: 'PM2.5',
                avg_value: '84',
                min_value: '50',
                max_value: '110',
              },
            ],
          },
        };
      }
      if (url.includes('/locations/6250050/latest')) {
        return {
          data: {
            results: [
              { sensorsId: 15520290, value: 40.5, datetime: { utc: new Date(Date.now() - 15 * 60000).toISOString() } },
              { sensorsId: 15520294, value: 3302, datetime: { utc: new Date(Date.now() - 15 * 60000).toISOString() } },
            ],
          },
        };
      }
      if (url.includes('/locations')) {
        return {
          data: {
            results: [
              {
                id: 6250050,
                name: `Industrial Area, Govindpura, ${legacyCity}`,
                locality: null,
                country: { code: 'IN', name: 'India' },
                provider: { name: 'AirGradient' },
                owner: { name: 'Agya Enterprises' },
                coordinates: { latitude: 23.26, longitude: 77.45 },
                datetimeLast: { utc: new Date(Date.now() - 15 * 60000).toISOString() },
                sensors: [
                  { id: 15520290, parameter: { name: 'pm1', displayName: 'PM1', units: 'µg/m³' } },
                  { id: 15520294, parameter: { name: 'um003', displayName: 'PM0.3 count', units: 'particles/cm³' } },
                ],
              },
            ],
          },
        };
      }
      return { data: { results: [] } };
    };

    try {
      const liveRes = await searchAirQuality({ city: legacyCity, refresh: true });
      assert.equal(liveRes.syncMetadata.mode, 'live_refresh');
      assert.equal(liveRes.syncMetadata.cachedStationsCount, 0);
      assert.equal(liveRes.items.some((i) => i.station.stationKey === oldStationKey), false);
      const activeCpcb = liveRes.separatedByProvider.cpcb.find((e) => e.station.name.includes('Active Station'));
      assert.ok(activeCpcb);
      assert.equal(activeCpcb.dataOrigin, 'live_api');
      assert.equal(activeCpcb.latestMeasurement.pollutants[0].unit, 'Unit not provided by source');

      const govindpura = liveRes.separatedByProvider.openaq.find((e) => e.station.locationId === '6250050');
      assert.ok(govindpura, 'Must match trailing city name when locality is null');
      assert.equal(govindpura.station.city, legacyCity);
      const um003 = govindpura.latestMeasurement.pollutants.find((p) => p.pollutant === 'UM003');
      assert.equal(um003.unit, 'particles/cm³');
      assert.equal(um003.unitVerified, true);
    } finally {
      axios.get = origGet;
      env.dataGovInApiKey = prevCpcbKey;
      env.openaqApiKey = prevOpenAqKey;
      clearOpenAqCache();
      await AirQualityMeasurement.deleteMany({ city: legacyCity });
      await MonitoringStation.deleteMany({ city: legacyCity });
      await ApiSyncLog.deleteMany({ city: legacyCity });
    }
  });

  it('36. Recommendation & Routine engines handle elevated raw PM2.5 when Official AQI is null without fabricating AQI', () => {
    const rawCpcbMeasurement = {
      stationName: 'Okhla Phase-2, Delhi - DPCC',
      officialAqi: null,
      freshness: 'Fresh',
      measurementTime: new Date(),
      attribution: 'CPCB / data.gov.in',
      pollutants: [
        { pollutant: 'PM2.5', value: 245, avg: 245, unit: 'Unit not provided by source' },
        { pollutant: 'PM10', value: 310, avg: 310, unit: 'Unit not provided by source' },
      ],
    };
    const recs = buildPersonalizedRecommendations({
      locationLabel: 'Delhi',
      measurement: rawCpcbMeasurement,
      familyPref: { childrenPresent: true, olderAdultsPresent: false, sensitiveGroupPrecautions: true },
    });
    assert.ok(recs.some((r) => /Limit Vigorous Outdoor Activity/i.test(r.title) && /245/.test(r.title)));
    assert.ok(recs.some((r) => r.category === 'commute'));
    assert.ok(recs.some((r) => r.category === 'indoor_air' && /HEPA/i.test(r.title)));
    assert.ok(recs.some((r) => r.category === 'family_safety'));
    assert.ok(recs.every((r) => !/Official AQI is 245/i.test(r.reason)));

    const routine = buildDailyRoutinePlan({
      locationLabel: 'Delhi',
      measurement: rawCpcbMeasurement,
      familyPref: { childrenPresent: true },
    });
    assert.equal(routine.officialAqi, null);
    assert.match(routine.slots[0].outdoorGuidance, /Avoid early-morning outdoor jogging/i);
    assert.match(routine.slots[0].why, /Official CPCB AQI unavailable from source/i);
  });

  it('37. Production CORS permits same-origin & configured CLIENT_URL while blocking untrusted origins', async () => {
    const prevEnv = env.nodeEnv;
    const prevClient = env.clientUrl;
    env.nodeEnv = 'production';
    env.clientUrl = 'https://app.breathewise.example';
    try {
      const sameOriginRes = await request(app)
        .get('/api/health/live')
        .set('Host', 'breathewise.run.app')
        .set('Origin', 'https://breathewise.run.app');
      assert.equal(sameOriginRes.status, 200);
      assert.equal(sameOriginRes.headers['access-control-allow-origin'], 'https://breathewise.run.app');

      const allowListedRes = await request(app)
        .get('/api/health/live')
        .set('Origin', 'https://app.breathewise.example');
      assert.equal(allowListedRes.status, 200);
      assert.equal(allowListedRes.headers['access-control-allow-origin'], 'https://app.breathewise.example');

      const blockedRes = await request(app)
        .get('/api/health/live')
        .set('Host', 'breathewise.run.app')
        .set('Origin', 'https://untrusted-site.example');
      assert.equal(blockedRes.status, 500);
    } finally {
      env.nodeEnv = prevEnv;
      env.clientUrl = prevClient;
    }
  });

  it('38. Razorpay auto-switches between Test Mode (rzp_test_) and Live Mode (rzp_live_) with UPI support & dual-slot isolation', async () => {
    const savedEnv = {
      razorpayKeyId: env.razorpayKeyId,
      razorpayKeySecret: env.razorpayKeySecret,
      razorpayWebhookSecret: env.razorpayWebhookSecret,
      razorpayTestKeyId: env.razorpayTestKeyId,
      razorpayTestKeySecret: env.razorpayTestKeySecret,
      razorpayTestWebhookSecret: env.razorpayTestWebhookSecret,
      razorpayLiveKeyId: env.razorpayLiveKeyId,
      razorpayLiveKeySecret: env.razorpayLiveKeySecret,
      razorpayLiveWebhookSecret: env.razorpayLiveWebhookSecret,
      razorpayMode: env.razorpayMode,
      razorpayLiveEnabled: env.razorpayLiveEnabled,
    };

    try {
      const buyerReg = await request(app).post('/api/auth/register').send({
        name: 'Razorpay Mode Tester',
        email: 'rzp.mode.tester@breathewise.test',
        password: 'Password123',
        confirmPassword: 'Password123',
        acceptTerms: true,
      });
      assert.equal(buyerReg.status, 201);
      const buyerToken = buyerReg.body.data.token;

      // 1. Primary rzp_live_ key works automatically even if legacy template flags say test/false
      env.razorpayKeyId = 'rzp_live_auto_check_001';
      env.razorpayKeySecret = 'live_secret_auto_001';
      env.razorpayWebhookSecret = 'live_wh_auto_001';
      env.razorpayTestKeyId = '';
      env.razorpayTestKeySecret = '';
      env.razorpayLiveKeyId = '';
      env.razorpayLiveKeySecret = '';
      env.razorpayMode = 'test';
      env.razorpayLiveEnabled = false;

      let plansRes = await request(app).get('/api/plans');
      assert.equal(plansRes.status, 200);
      assert.equal(plansRes.body.data.razorpay.configured, true);
      assert.equal(plansRes.body.data.razorpay.mode, 'live');
      assert.equal(plansRes.body.data.razorpay.liveEnabled, true);
      assert.equal(plansRes.body.data.razorpay.upiSupported, true);

      setRazorpayClientOverride({
        orders: {
          create: async (opts) => ({
            id: opts.notes.gatewayMode === 'live' ? 'order_live_upi_001' : 'order_test_upi_001',
            amount: opts.amount,
            currency: opts.currency,
          }),
        },
        payments: {
          fetch: async (id) => ({
            id,
            order_id: id === 'pay_live_upi_001' ? 'order_live_upi_001' : 'order_test_upi_001',
            amount: 29900,
            status: 'captured',
            method: 'upi',
          }),
        },
      });

      const liveOrderRes = await request(app)
        .post('/api/payments/create-order')
        .set('Authorization', `Bearer ${buyerToken}`)
        .send({ planSlug: 'plus-monthly' });
      assert.equal(liveOrderRes.status, 201);
      assert.equal(liveOrderRes.body.data.razorpayMode, 'live');
      assert.equal(liveOrderRes.body.data.razorpayKeyId, 'rzp_live_auto_check_001');
      assert.equal(liveOrderRes.body.data.order.gatewayMode, 'live');

      const liveSig = computeHmacSha256(
        `${liveOrderRes.body.data.order.razorpayOrderId}|pay_live_upi_001`,
        'live_secret_auto_001'
      );
      const liveVerify = await request(app)
        .post('/api/payments/verify')
        .set('Authorization', `Bearer ${buyerToken}`)
        .send({
          internalOrderId: liveOrderRes.body.data.order.internalOrderId,
          razorpay_order_id: liveOrderRes.body.data.order.razorpayOrderId,
          razorpay_payment_id: 'pay_live_upi_001',
          razorpay_signature: liveSig,
        });
      assert.equal(liveVerify.status, 200);
      assert.equal(liveVerify.body.data.payment.gatewayMode, 'live');
      assert.equal(liveVerify.body.data.payment.paymentMethodType, 'upi');

      // 2. Switching primary key to rzp_test_ seamlessly activates test mode
      env.razorpayKeyId = 'rzp_test_auto_check_002';
      env.razorpayKeySecret = 'test_secret_auto_002';
      env.razorpayWebhookSecret = 'test_wh_auto_002';

      plansRes = await request(app).get('/api/plans');
      assert.equal(plansRes.status, 200);
      assert.equal(plansRes.body.data.razorpay.mode, 'test');
      assert.equal(plansRes.body.data.razorpay.liveEnabled, false);

      const testOrderRes = await request(app)
        .post('/api/payments/create-order')
        .set('Authorization', `Bearer ${buyerToken}`)
        .send({ planSlug: 'plus-monthly' });
      assert.equal(testOrderRes.status, 201);
      assert.equal(testOrderRes.body.data.razorpayMode, 'test');
      assert.equal(testOrderRes.body.data.razorpayKeyId, 'rzp_test_auto_check_002');
      assert.equal(testOrderRes.body.data.order.gatewayMode, 'test');

      const testSig = computeHmacSha256(
        `${testOrderRes.body.data.order.razorpayOrderId}|pay_test_upi_002`,
        'test_secret_auto_002'
      );
      const testVerify = await request(app)
        .post('/api/payments/verify')
        .set('Authorization', `Bearer ${buyerToken}`)
        .send({
          internalOrderId: testOrderRes.body.data.order.internalOrderId,
          razorpay_order_id: testOrderRes.body.data.order.razorpayOrderId,
          razorpay_payment_id: 'pay_test_upi_002',
          razorpay_signature: testSig,
        });
      assert.equal(testVerify.status, 200);
      assert.equal(testVerify.body.data.payment.gatewayMode, 'test');
      assert.equal(testVerify.body.data.payment.paymentMethodType, 'upi');

      // 3. Dual-slot mode + webhook isolation
      env.razorpayKeyId = '';
      env.razorpayKeySecret = '';
      env.razorpayWebhookSecret = '';
      env.razorpayTestKeyId = 'rzp_test_slot_003';
      env.razorpayTestKeySecret = 'test_slot_sec_003';
      env.razorpayTestWebhookSecret = 'test_slot_wh_003';
      env.razorpayLiveKeyId = 'rzp_live_slot_003';
      env.razorpayLiveKeySecret = 'live_slot_sec_003';
      env.razorpayLiveWebhookSecret = 'live_slot_wh_003';

      env.razorpayMode = 'test';
      const testSlotRes = await request(app).get('/api/plans');
      assert.equal(testSlotRes.body.data.razorpay.mode, 'test');
      assert.equal(testSlotRes.body.data.razorpay.keyId, 'rzp_test_slot_003');
      assert.equal(testSlotRes.body.data.razorpay.testConfigured, true);
      assert.equal(testSlotRes.body.data.razorpay.liveConfigured, true);

      env.razorpayMode = 'live';
      const liveSlotRes = await request(app).get('/api/plans');
      assert.equal(liveSlotRes.body.data.razorpay.mode, 'live');
      assert.equal(liveSlotRes.body.data.razorpay.keyId, 'rzp_live_slot_003');

      // Cross-mode webhook spoof check: test webhook secret cannot fulfill a live order
      env.razorpayMode = 'auto';
      const crossWhBody = JSON.stringify({
        event: 'payment.captured',
        payload: {
          payment: {
            entity: {
              id: 'pay_live_spoof_001',
              order_id: liveOrderRes.body.data.order.razorpayOrderId,
              amount: 29900,
              method: 'upi',
            },
          },
        },
      });
      const testSpoofSig = computeHmacSha256(crossWhBody, 'test_slot_wh_003');
      const spoofRes = await request(app)
        .post('/api/webhooks/razorpay')
        .set('Content-Type', 'application/json')
        .set('x-razorpay-signature', testSpoofSig)
        .set('x-razorpay-event-id', 'evt_cross_mode_001')
        .send(crossWhBody);
      assert.equal(spoofRes.status, 200);
      assert.equal(spoofRes.body.status, 'failed');

      // 4. Razorpay 401 Authentication failed surfaces actionable GATEWAY_AUTH_FAILED error
      setRazorpayClientOverride({
        orders: {
          create: async () => {
            const err = { statusCode: 401, error: { description: 'Authentication failed' } };
            throw err;
          },
        },
      });
      const authFailRes = await request(app)
        .post('/api/payments/create-order')
        .set('Authorization', `Bearer ${buyerToken}`)
        .send({ planSlug: 'plus-monthly' });
      assert.equal(authFailRes.status, 502);
      assert.equal(authFailRes.body.error.code, 'GATEWAY_AUTH_FAILED');
      assert.match(authFailRes.body.error.message, /Authentication failed/i);
    } finally {
      setRazorpayClientOverride(null);
      Object.assign(env, savedEnv);
    }
  });
});
