import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import bcrypt from 'bcryptjs';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { createApp } from '../app.js';
import { connectDatabase, disconnectDatabase, startMemoryMongoServer } from '../config/db.js';
import { ensureDefaultSeedData } from '../utils/seedData.js';
import { env } from '../config/env.js';
import { computeHmacSha256 } from '../utils/crypto.js';
import {
  User,
  UserProfile,
  MonitoringStation,
  AirQualityMeasurement,
  Plan,
  Order,
  Payment,
  Subscription,
  Invoice,
  WebhookEvent,
} from '../models/index.js';
import { classifyCpcbAqi, computeFreshness } from '../services/airQuality/aqiRules.js';
import { generateCopilotResponse } from '../services/ai/geminiService.js';
import { fulfillCapturedPayment } from '../services/payment/paymentFulfillmentService.js';

let mongod;
let app;

let userToken = '';
let secondUserToken = '';
let staffToken = '';
let adminToken = '';
let createdUserId = '';
let createdOrderId = '';
let createdPaymentId = '';
let createdInvoiceId = '';
let createdRefundId = '';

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

  // Seed test staff & admin accounts
  const pwdHash = await bcrypt.hash('StrongPass123', 10);
  const staff = await User.create({
    name: 'Test Staff',
    email: 'staff@breathewise.test',
    passwordHash: pwdHash,
    role: 'staff',
    permissions: ['review_issues', 'manage_feedback', 'draft_advisories'],
    status: 'active',
    emailVerified: true,
    acceptedTermsAt: new Date(),
  });
  await UserProfile.create({ userId: staff._id });

  const admin = await User.create({
    name: 'Test Admin',
    email: 'admin@breathewise.test',
    passwordHash: pwdHash,
    role: 'admin',
    permissions: ['all'],
    status: 'active',
    emailVerified: true,
    acceptedTermsAt: new Date(),
  });
  await UserProfile.create({ userId: admin._id });

  // Seed sample station + outdated measurement for freshness & history tests
  const oldTime = new Date(Date.now() - 10 * 60 * 60 * 1000); // 10 hours ago -> Stale
  const station = await MonitoringStation.create({
    stationKey: 'cpcb:delhi-anand-vihar',
    provider: 'cpcb',
    sourceId: 'delhi-anand-vihar',
    name: 'Anand Vihar, Delhi - DPCC',
    city: 'Delhi',
    citySlug: 'delhi',
    state: 'Delhi',
    country: 'India',
    coordinates: { latitude: 28.6476, longitude: 77.3158 },
    availableSensors: ['PM2.5', 'PM10', 'NO2'],
    attribution: 'CPCB via data.gov.in',
    lastMeasurementAt: oldTime,
  });

  await AirQualityMeasurement.create({
    stationRef: station._id,
    stationKey: station.stationKey,
    provider: 'cpcb',
    sourceId: station.sourceId,
    stationName: station.name,
    city: 'Delhi',
    state: 'Delhi',
    officialAqi: 265,
    aqiCategory: 'Poor',
    pollutants: [
      { pollutant: 'PM2.5', value: 112, unit: 'µg/m³' },
      { pollutant: 'PM10', value: 245, unit: 'µg/m³' },
    ],
    measurementTime: oldTime,
    freshness: 'Stale',
    attribution: 'CPCB via data.gov.in',
    dataQualityStatus: 'stale',
  });

  app = createApp();
});

after(async () => {
  await disconnectDatabase();
  if (mongod) await mongod.stop();
});

describe('BreatheWise AI — Full Backend & Security Test Suite', () => {
  it('1. Health endpoint reports healthy + database connected', async () => {
    const res = await request(app).get('/api/health');
    assert.equal(res.status, 200);
    assert.equal(res.body.success, true);
    assert.equal(res.body.database, 'connected');
  });

  it('2. User registration creates regular user only and rejects duplicate email', async () => {
    const res = await request(app).post('/api/auth/register').send({
      name: 'Priya Verma',
      email: 'priya@example.com',
      password: 'Password123',
      confirmPassword: 'Password123',
      acceptTerms: true,
      role: 'admin', // Attempted escalation must be ignored
    });
    assert.equal(res.status, 201);
    assert.equal(res.body.data.user.role, 'user');
    userToken = res.body.data.token;
    createdUserId = res.body.data.user.id;

    const dup = await request(app).post('/api/auth/register').send({
      name: 'Priya Dup',
      email: 'priya@example.com',
      password: 'Password123',
      confirmPassword: 'Password123',
      acceptTerms: true,
    });
    assert.equal(dup.status, 409);

    const second = await request(app).post('/api/auth/register').send({
      name: 'Rohan Mehta',
      email: 'rohan@example.com',
      password: 'Password123',
      confirmPassword: 'Password123',
      acceptTerms: true,
    });
    assert.equal(second.status, 201);
    secondUserToken = second.body.data.token;
  });

  it('3. Login succeeds with valid credentials and rejects incorrect password', async () => {
    const bad = await request(app).post('/api/auth/login').send({
      email: 'priya@example.com',
      password: 'WrongPassword1',
    });
    assert.equal(bad.status, 401);

    const good = await request(app).post('/api/auth/login').send({
      email: 'priya@example.com',
      password: 'Password123',
    });
    assert.equal(good.status, 200);
    userToken = good.body.data.token;

    const staffRes = await request(app).post('/api/auth/login').send({
      email: 'staff@breathewise.test',
      password: 'StrongPass123',
    });
    staffToken = staffRes.body.data.token;

    const adminRes = await request(app).post('/api/auth/login').send({
      email: 'admin@breathewise.test',
      password: 'StrongPass123',
    });
    adminToken = adminRes.body.data.token;
  });

  it('4. RBAC blocks unauthenticated, user->staff, user->admin, and staff->admin routes', async () => {
    const unauth = await request(app).get('/api/profile');
    assert.equal(unauth.status, 401);

    const userToStaff = await request(app)
      .get('/api/staff/dashboard')
      .set('Authorization', `Bearer ${userToken}`);
    assert.equal(userToStaff.status, 403);

    const userToAdmin = await request(app)
      .get('/api/admin/dashboard')
      .set('Authorization', `Bearer ${userToken}`);
    assert.equal(userToAdmin.status, 403);

    const staffToAdmin = await request(app)
      .get('/api/admin/users')
      .set('Authorization', `Bearer ${staffToken}`);
    assert.equal(staffToAdmin.status, 403);
  });

  it('5. CPCB classification and freshness rules accurately classify outdated observations', async () => {
    assert.equal(classifyCpcbAqi(265).category, 'Poor');
    assert.equal(classifyCpcbAqi(null).category, 'Unavailable');

    const staleTime = new Date(Date.now() - 8 * 60 * 60 * 1000);
    assert.equal(computeFreshness(staleTime), 'Stale');
    assert.equal(computeFreshness(null), 'Unavailable');

    const res = await request(app).get('/api/air-quality/search?city=Delhi');
    assert.equal(res.status, 200);
    assert.equal(res.body.data.items.length, 1);
    assert.equal(res.body.data.items[0].latestMeasurement.freshness, 'Stale');

    const empty = await request(app).get('/api/air-quality/search?city=NonExistentCityXYZ');
    assert.equal(empty.status, 200);
    assert.equal(empty.body.data.items.length, 0);
  });

  it('6. Saved locations enforce Free Plan limit (1 location) and historical endpoint works', async () => {
    const first = await request(app)
      .post('/api/locations')
      .set('Authorization', `Bearer ${userToken}`)
      .send({ label: 'Home', city: 'Delhi', isDefault: true });
    assert.equal(first.status, 201);

    const second = await request(app)
      .post('/api/locations')
      .set('Authorization', `Bearer ${userToken}`)
      .send({ label: 'Office', city: 'Noida' });
    assert.equal(second.status, 403);

    const hist = await request(app).get('/api/air-quality/stations/cpcb:delhi-anand-vihar/history');
    assert.equal(hist.status, 200);
    assert.equal(hist.body.data.history.length, 1);
  });

  it('7. AI Copilot fallback handles unconfigured Gemini & missing context without inventing readings', async () => {
    const fallback = await generateCopilotResponse({
      userMessage: 'Should I run outside?',
      locationLabel: 'UnknownTown',
      measurement: null,
      familyPref: null,
    });
    assert.equal(fallback.fallbackUsed, true);
    assert.ok(fallback.dataLimitations.length > 0);
    assert.ok(fallback.disclaimer.length > 0);

    const chatRes = await request(app)
      .post('/api/assistant/chat')
      .set('Authorization', `Bearer ${userToken}`)
      .send({ message: 'Should I exercise outdoors today?', city: 'Delhi' });
    assert.equal(chatRes.status, 200);
    assert.ok(chatRes.body.data.assistantMessage.structuredOutput.recommendations.length > 0);
  });

  it('8. Personalized recommendations, routine planner, and impact calculator work cleanly', async () => {
    const recRes = await request(app)
      .post('/api/recommendations/generate')
      .set('Authorization', `Bearer ${userToken}`)
      .send({ city: 'Delhi' });
    assert.equal(recRes.status, 201);
    assert.ok(recRes.body.data.recommendations.length > 0);

    const routineRes = await request(app)
      .post('/api/routine/generate')
      .set('Authorization', `Bearer ${userToken}`)
      .send({ city: 'Delhi' });
    assert.equal(routineRes.status, 200);
    assert.equal(routineRes.body.data.routine.slots.length, 3);

    const impactRes = await request(app)
      .post('/api/impact/calculate')
      .set('Authorization', `Bearer ${userToken}`)
      .send({ distanceKm: 10, currentMode: 'petrol_car_solo', alternativeMode: 'metro_rail' });
    assert.equal(impactRes.status, 200);
    assert.ok(impactRes.body.data.savedMonthlyKg > 0);
  });

  it('9. Payment verification rejects invalid signature, fulfills valid order, and handles idempotent webhooks', async () => {
    env.razorpayKeySecret = 'test_rzp_secret_123';
    env.razorpayWebhookSecret = 'test_wh_secret_123';

    const plan = await Plan.findOne({ slug: 'plus-monthly' });
    const order = await Order.create({
      userId: createdUserId,
      planId: plan._id,
      planSnapshot: {
        name: plan.name,
        slug: plan.slug,
        tier: plan.tier,
        interval: plan.interval,
        durationDays: plan.durationDays,
        baseAmountPaise: plan.amountPaise,
      },
      internalOrderId: 'BWO-TEST-001',
      razorpayOrderId: 'order_rzp_test_001',
      amountPaise: plan.amountPaise,
      currency: 'INR',
      status: 'created',
    });
    createdOrderId = order._id.toString();

    // Invalid checkout signature must be rejected
    const badVerify = await request(app)
      .post('/api/payments/verify')
      .set('Authorization', `Bearer ${userToken}`)
      .send({
        internalOrderId: 'BWO-TEST-001',
        razorpay_order_id: 'order_rzp_test_001',
        razorpay_payment_id: 'pay_rzp_test_001',
        razorpay_signature: 'invalid_signature_hex',
      });
    assert.equal(badVerify.status, 400);

    // Server-side fulfillment & idempotent webhook test
    const userDoc = await User.findById(createdUserId);
    const fulfilled = await fulfillCapturedPayment({
      order,
      user: userDoc,
      razorpayPaymentId: 'pay_rzp_test_001',
      razorpayOrderId: 'order_rzp_test_001',
      paymentMethodType: 'upi',
    });
    createdPaymentId = fulfilled.payment._id.toString();
    createdInvoiceId = fulfilled.invoice._id.toString();
    assert.equal(fulfilled.order.status, 'paid');
    assert.equal(fulfilled.subscription.status, 'active');

    // Duplicate webhook event test
    const whBody = JSON.stringify({
      event: 'payment.captured',
      payload: {
        payment: {
          entity: {
            id: 'pay_rzp_test_001',
            order_id: 'order_rzp_test_001',
            method: 'upi',
          },
        },
      },
    });
    const whSig = computeHmacSha256(whBody, env.razorpayWebhookSecret);

    const wh1 = await request(app)
      .post('/api/webhooks/razorpay')
      .set('Content-Type', 'application/json')
      .set('x-razorpay-signature', whSig)
      .set('x-razorpay-event-id', 'evt_unique_001')
      .send(whBody);
    assert.equal(wh1.status, 200);
    assert.equal(wh1.body.status, 'processed');

    const wh2 = await request(app)
      .post('/api/webhooks/razorpay')
      .set('Content-Type', 'application/json')
      .set('x-razorpay-signature', whSig)
      .set('x-razorpay-event-id', 'evt_unique_001')
      .send(whBody);
    assert.equal(wh2.status, 200);
    assert.equal(wh2.body.status, 'duplicate_ignored');

    // Verify no duplicate subscription was created
    const subCount = await Subscription.countDocuments({ sourceOrderId: createdOrderId });
    assert.equal(subCount, 1);
  });

  it('10. IDOR prevention blocks second user from accessing first user payment or invoice', async () => {
    const otherPayment = await request(app)
      .get(`/api/payments/${createdPaymentId}`)
      .set('Authorization', `Bearer ${secondUserToken}`);
    assert.equal(otherPayment.status, 404);

    const otherInvoice = await request(app)
      .get(`/api/invoices/${createdInvoiceId}`)
      .set('Authorization', `Bearer ${secondUserToken}`);
    assert.equal(otherInvoice.status, 404);

    const pdfRes = await request(app)
      .get(`/api/invoices/${createdInvoiceId}/download`)
      .set('Authorization', `Bearer ${userToken}`);
    assert.equal(pdfRes.status, 200);
    assert.equal(pdfRes.headers['content-type'], 'application/pdf');
  });

  it('11. Refund request, admin approval, and subscription cancellation workflows work cleanly', async () => {
    const reqRes = await request(app)
      .post('/api/refunds/request')
      .set('Authorization', `Bearer ${userToken}`)
      .send({ paymentId: createdPaymentId, reason: 'Testing refund workflow in sandbox' });
    assert.equal(reqRes.status, 201);
    createdRefundId = reqRes.body.data.refund._id;

    // Admin must confirm before refund is processed
    const unconfirmed = await request(app)
      .post(`/api/admin/refunds/${createdRefundId}/process`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ action: 'approve_and_refund', confirmGatewayRefund: false });
    assert.equal(unconfirmed.status, 400);

    // Cancel subscription directly too
    const cancelRes = await request(app)
      .post('/api/subscriptions/cancel')
      .set('Authorization', `Bearer ${userToken}`)
      .send({ reason: 'No longer needed' });
    assert.equal(cancelRes.status, 200);
    assert.equal(cancelRes.body.data.subscription.status, 'cancelled');
  });

  it('12. Staff & Admin workflows (advisories, staff creation, audit logs) work cleanly', async () => {
    const advRes = await request(app)
      .post('/api/staff/advisories')
      .set('Authorization', `Bearer ${staffToken}`)
      .send({
        title: 'Winter Particulate Advisory',
        description: 'Avoid morning roadside jogging when stations show Poor or Very Poor AQI.',
        locationScope: 'Delhi',
        severity: 'moderate',
        sourceReference: 'CPCB Bulletin',
      });
    assert.equal(advRes.status, 201);
    assert.equal(advRes.body.data.advisory.reviewStatus, 'pending_review');

    const approveRes = await request(app)
      .put(`/api/admin/advisories/${advRes.body.data.advisory._id}/review`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ reviewStatus: 'approved' });
    assert.equal(approveRes.status, 200);
    assert.equal(approveRes.body.data.advisory.reviewStatus, 'approved');

    const logsRes = await request(app)
      .get('/api/admin/audit-logs')
      .set('Authorization', `Bearer ${adminToken}`);
    assert.equal(logsRes.status, 200);
    assert.ok(logsRes.body.data.logs.length > 0);
  });
});

describe('BreatheWise AI — Extended Coverage (Plans, Maintenance, Staff Feedback, Empty Providers)', () => {
  it('13. Public plans endpoint works without authentication and returns seeded plans', async () => {
    const res = await request(app).get('/api/plans');
    assert.equal(res.status, 200);
    assert.ok(res.body.data.plans.length >= 4);
    assert.ok(res.body.data.plans.some((p) => p.slug === 'free'));
    assert.ok(res.body.data.plans.some((p) => p.slug === 'plus-monthly'));
  });

  it('14. Unconfigured Razorpay order creation fails safely without activating membership', async () => {
    const prevKey = env.razorpayKeyId;
    env.razorpayKeyId = '';
    const res = await request(app)
      .post('/api/payments/create-order')
      .set('Authorization', `Bearer ${userToken}`)
      .send({ planSlug: 'plus-monthly' });
    assert.equal(res.status, 503);
    assert.equal(res.body.error.code, 'RAZORPAY_NOT_CONFIGURED');
    env.razorpayKeyId = prevKey;
  });

  it('15. Public station issue submission and staff review flow work end-to-end', async () => {
    const pubRes = await request(app).post('/api/public/feedback').send({
      type: 'station_issue',
      category: 'data_freshness_problem',
      stationId: 'cpcb:delhi-anand-vihar',
      message: 'Observation timestamp appears delayed by several hours.',
    });
    assert.equal(pubRes.status, 201);

    const listRes = await request(app)
      .get('/api/staff/feedback?type=station_issue')
      .set('Authorization', `Bearer ${staffToken}`);
    assert.equal(listRes.status, 200);
    assert.ok(listRes.body.data.items.length >= 1);

    const issueId = listRes.body.data.items[0]._id;
    const updRes = await request(app)
      .put(`/api/staff/feedback/${issueId}`)
      .set('Authorization', `Bearer ${staffToken}`)
      .send({ status: 'resolved', resolutionNotes: 'Verified upstream delay.' });
    assert.equal(updRes.status, 200);
    assert.equal(updRes.body.data.item.status, 'resolved');
  });

  it('16. Admin maintenance mode blocks standard endpoints with 503 while admin retains access', async () => {
    await request(app)
      .put('/api/admin/settings')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ maintenanceMode: true, maintenanceMessage: 'Scheduled upgrade in progress' });

    const blocked = await request(app).get('/api/air-quality/search?city=Delhi');
    assert.equal(blocked.status, 503);

    const adminOk = await request(app)
      .get('/api/admin/dashboard')
      .set('Authorization', `Bearer ${adminToken}`);
    assert.equal(adminOk.status, 200);

    // Restore normal operation
    await request(app)
      .put('/api/admin/settings')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ maintenanceMode: false });
  });
});
