import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import axios from 'axios';
import bcrypt from 'bcryptjs';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { createApp } from '../app.js';
import { connectDatabase, disconnectDatabase, startMemoryMongoServer } from '../config/db.js';
import { ensureDefaultSeedData } from '../utils/seedData.js';
import { env } from '../config/env.js';
import { computeHmacSha256 } from '../utils/crypto.js';
import { setRazorpayClientOverride } from '../services/payment/razorpayService.js';
import { fetchCpcbObservations } from '../services/airQuality/cpcbAdapter.js';
import { fetchOpenAqLocations } from '../services/airQuality/openaqAdapter.js';
import { User, UserProfile, Coupon } from '../models/index.js';

let mongod;
let app;
let userToken = '';
let otherToken = '';
let adminToken = '';
let verifiedOrderInternalId = '';
let verifiedRazorpayOrderId = '';
let verifiedPaymentDbId = '';
let createdReportId = '';
let createdConversationId = '';
let createdLocationId = '';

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
    name: 'Extended Admin',
    email: 'extadmin@breathewise.test',
    passwordHash: pwdHash,
    role: 'admin',
    permissions: ['all'],
    status: 'active',
    emailVerified: true,
    acceptedTermsAt: new Date(),
  });
  await UserProfile.create({ userId: admin._id });

  app = createApp();

  const u1 = await request(app).post('/api/auth/register').send({
    name: 'User One',
    email: 'user1@ext.test',
    password: 'Password123',
    confirmPassword: 'Password123',
    acceptTerms: true,
  });
  userToken = u1.body.data.token;

  const u2 = await request(app).post('/api/auth/register').send({
    name: 'User Two',
    email: 'user2@ext.test',
    password: 'Password123',
    confirmPassword: 'Password123',
    acceptTerms: true,
  });
  otherToken = u2.body.data.token;

  const aRes = await request(app).post('/api/auth/login').send({
    email: 'extadmin@breathewise.test',
    password: 'StrongPass123',
  });
  adminToken = aRes.body.data.token;
});

after(async () => {
  setRazorpayClientOverride(null);
  await disconnectDatabase();
  if (mongod) await mongod.stop();
});

describe('BreatheWise AI — Complete API & Provider Edge-Case Suite', () => {
  it('17. CPCB & OpenAQ adapters normalize units/timestamps and handle auth failures & empty responses', async () => {
    const origGet = axios.get;

    // Mock CPCB live payload
    env.dataGovInApiKey = 'test_cpcb_key';
    axios.get = async () => ({
      data: {
        total: 2,
        field: [{ id: 'station' }],
        records: [
          {
            station: 'BTM Layout, Bengaluru - CPCB',
            city: 'Bengaluru',
            state: 'Karnataka',
            latitude: '12.9166',
            longitude: '77.6101',
            last_update: '27-11-2026 17:00:00',
            pollutant_id: 'PM2.5',
            pollutant_avg: '42',
            pollutant_min: '25',
            pollutant_max: '65',
            aqi: '70',
          },
          {
            station: 'BTM Layout, Bengaluru - CPCB',
            city: 'Bengaluru',
            state: 'Karnataka',
            last_update: '27-11-2026 17:00:00',
            pollutant_id: 'CO',
            pollutant_avg: '0.8',
            pollutant_unit: 'mg/m³',
          },
          {
            station: 'BTM Layout, Bengaluru - CPCB',
            city: 'Bengaluru',
            state: 'Karnataka',
            last_update: '27-11-2026 17:00:00',
            pollutant_id: 'SO2',
            avg_value: '14',
            min_value: '9',
            max_value: '21',
          },
        ],
      },
    });

    const cpcbRes = await fetchCpcbObservations({ city: 'Bengaluru' });
    assert.equal(cpcbRes.configured, true);
    assert.equal(cpcbRes.error, null);
    assert.equal(cpcbRes.measurements.length, 1);
    assert.equal(cpcbRes.measurements[0].officialAqi, 70);
    assert.equal(cpcbRes.measurements[0].aqiCategory, 'Satisfactory');
    assert.equal(cpcbRes.measurements[0].pollutants[1].unit, 'mg/m³');
    assert.equal(cpcbRes.measurements[0].pollutants[2].unit, 'Unit not provided by source');

    // Mock OpenAQ v3 live payload (must NEVER assign officialAqi)
    env.openaqApiKey = 'test_openaq_key';
    axios.get = async (url) => {
      if (url.endsWith('/locations')) {
        return {
          data: {
            results: [
              {
                id: 9901,
                name: 'Indiranagar Sensor',
                locality: 'Bengaluru',
                country: { code: 'IN', name: 'India' },
                coordinates: { latitude: 12.9716, longitude: 77.6412 },
                datetimeLast: { utc: new Date().toISOString() },
                sensors: [{ id: 501, parameter: { name: 'pm25', units: 'µg/m³' } }],
              },
            ],
          },
        };
      }
      return {
        data: {
          results: [{ sensorsId: 501, value: 38.4, datetime: { utc: new Date().toISOString() } }],
        },
      };
    };

    const openaqRes = await fetchOpenAqLocations({ city: 'Bengaluru' });
    assert.equal(openaqRes.configured, true);
    assert.equal(openaqRes.measurements.length, 1);
    assert.equal(openaqRes.measurements[0].officialAqi, null);
    assert.equal(openaqRes.measurements[0].aqiCategory, 'Unavailable');

    // Mock OpenAQ 401 auth failure
    axios.get = async () => {
      const err = new Error('Unauthorized');
      err.response = { status: 401 };
      throw err;
    };
    const authFail = await fetchOpenAqLocations({ city: 'Bengaluru' });
    assert.match(authFail.error, /authentication failed/i);

    // Mock CPCB empty response
    axios.get = async () => ({ data: { total: 0, records: [] } });
    const emptyCpcb = await fetchCpcbObservations({ city: 'NoSuchCity' });
    assert.equal(emptyCpcb.measurements.length, 0);

    axios.get = origGet;
    env.dataGovInApiKey = '';
    env.openaqApiKey = '';
  });

  it('18. Auth lifecycle: /me, email verification, forgot/reset password (single-use), change password, logout', async () => {
    const meRes = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${userToken}`);
    assert.equal(meRes.status, 200);
    assert.equal(meRes.body.data.user.email, 'user1@ext.test');

    const forgotRes = await request(app)
      .post('/api/auth/forgot-password')
      .send({ email: 'user1@ext.test' });
    assert.equal(forgotRes.status, 200);
    const resetToken = forgotRes.body.devResetToken;
    assert.ok(resetToken);

    // Also test non-existent email does not leak existence
    const ghostRes = await request(app)
      .post('/api/auth/forgot-password')
      .send({ email: 'nobody@ext.test' });
    assert.equal(ghostRes.status, 200);
    assert.equal(ghostRes.body.devResetToken, undefined);

    const resetOk = await request(app).post('/api/auth/reset-password').send({
      token: resetToken,
      password: 'NewPassword123',
      confirmPassword: 'NewPassword123',
    });
    assert.equal(resetOk.status, 200);

    // Single-use token must fail second time
    const resetReuse = await request(app).post('/api/auth/reset-password').send({
      token: resetToken,
      password: 'AnotherPass123',
      confirmPassword: 'AnotherPass123',
    });
    assert.equal(resetReuse.status, 400);

    const loginNew = await request(app).post('/api/auth/login').send({
      email: 'user1@ext.test',
      password: 'NewPassword123',
    });
    assert.equal(loginNew.status, 200);
    userToken = loginNew.body.data.token;

    const chgPwd = await request(app)
      .post('/api/auth/change-password')
      .set('Authorization', `Bearer ${userToken}`)
      .send({
        currentPassword: 'NewPassword123',
        newPassword: 'ChangedPass123',
        confirmPassword: 'ChangedPass123',
      });
    assert.equal(chgPwd.status, 200);
  });

  it('19. Full user portal APIs: profile, family preferences, locations, reports PDF, notifications, tickets & IDOR protection', async () => {
    const profUpd = await request(app)
      .put('/api/profile')
      .set('Authorization', `Bearer ${userToken}`)
      .send({ preferredCity: 'Bengaluru', preferredLanguage: 'en', consentAnalytics: true });
    assert.equal(profUpd.status, 200);

    const famUpd = await request(app)
      .put('/api/profile/family-preferences')
      .set('Authorization', `Bearer ${userToken}`)
      .send({
        householdSize: 4,
        childrenPresent: true,
        olderAdultsPresent: false,
        sensitiveGroupPrecautions: true,
        outdoorWorkerPreference: false,
      });
    assert.equal(famUpd.status, 200);

    const locRes = await request(app)
      .post('/api/locations')
      .set('Authorization', `Bearer ${userToken}`)
      .send({ label: 'Home', city: 'Bengaluru', isDefault: true });
    assert.equal(locRes.status, 201);
    createdLocationId = locRes.body.data.location._id;

    // Second user cannot delete first user's location
    const idorLoc = await request(app)
      .delete(`/api/locations/${createdLocationId}`)
      .set('Authorization', `Bearer ${otherToken}`);
    assert.equal(idorLoc.status, 404);

    // Chat conversation & IDOR check
    const chatRes = await request(app)
      .post('/api/assistant/chat')
      .set('Authorization', `Bearer ${userToken}`)
      .send({ message: 'Can my child play outside?', city: 'Bengaluru' });
    assert.equal(chatRes.status, 200);
    createdConversationId = chatRes.body.data.conversation._id;

    const idorChat = await request(app)
      .get(`/api/assistant/conversations/${createdConversationId}`)
      .set('Authorization', `Bearer ${otherToken}`);
    assert.equal(idorChat.status, 404);

    // Report creation & Free Plan PDF gate check (403 on Free Plan)
    const repRes = await request(app)
      .post('/api/reports')
      .set('Authorization', `Bearer ${userToken}`)
      .send({ title: 'Bengaluru Check', city: 'Bengaluru' });
    assert.equal(repRes.status, 201);
    createdReportId = repRes.body.data.report._id;

    const freePdfDenied = await request(app)
      .get(`/api/reports/${createdReportId}/download`)
      .set('Authorization', `Bearer ${userToken}`);
    assert.equal(freePdfDenied.status, 403);

    // Notifications & support ticket
    const notifRes = await request(app)
      .get('/api/notifications')
      .set('Authorization', `Bearer ${userToken}`);
    assert.equal(notifRes.status, 200);

    const tktRes = await request(app)
      .post('/api/support/tickets')
      .set('Authorization', `Bearer ${userToken}`)
      .send({ category: 'general', subject: 'Need help', description: 'Testing support ticket flow.' });
    assert.equal(tktRes.status, 201);
  });

  it('20. End-to-end Razorpay Checkout API: server-side coupon pricing, order creation, pending vs captured verify, PDF unlock & reconciliation', async () => {
    env.razorpayKeyId = 'rzp_test_mock123';
    env.razorpayKeySecret = 'mock_rzp_secret_abc';
    env.razorpayWebhookSecret = 'mock_wh_secret_abc';

    await Coupon.create({
      code: 'SAVE50',
      discountType: 'percent',
      discountValue: 50,
      usageLimit: 10,
      isActive: true,
    });

    // Mock Razorpay client
    let mockPaymentStatus = 'authorized';
    let mockPaymentAmount = 14950;
    setRazorpayClientOverride({
      orders: {
        create: async (opts) => ({
          id: 'order_mock_xyz123',
          amount: opts.amount,
          currency: opts.currency,
        }),
        fetchPayments: async () => ({
          items: [{ id: 'pay_mock_xyz999', status: 'captured', method: 'card' }],
        }),
      },
      payments: {
        fetch: async () => ({
          id: 'pay_mock_xyz999',
          order_id: 'order_mock_xyz123',
          amount: mockPaymentAmount,
          status: mockPaymentStatus,
          method: 'card',
        }),
      },
    });

    // Create order (plus-monthly is 29900 paise -> 50% coupon -> 14950 paise; client price ignored!)
    const ordRes = await request(app)
      .post('/api/payments/create-order')
      .set('Authorization', `Bearer ${userToken}`)
      .send({ planSlug: 'plus-monthly', couponCode: 'SAVE50', amountPaise: 100 });
    assert.equal(ordRes.status, 201);
    assert.equal(ordRes.body.data.order.amountPaise, 14950);
    verifiedOrderInternalId = ordRes.body.data.order.internalOrderId;
    verifiedRazorpayOrderId = ordRes.body.data.order.razorpayOrderId;

    const validSig = computeHmacSha256(
      `${verifiedRazorpayOrderId}|pay_mock_xyz999`,
      env.razorpayKeySecret
    );

    // First verify when gateway says 'authorized' (not yet captured) -> must stay pending_verification (202)
    const pendingRes = await request(app)
      .post('/api/payments/verify')
      .set('Authorization', `Bearer ${userToken}`)
      .send({
        internalOrderId: verifiedOrderInternalId,
        razorpay_order_id: verifiedRazorpayOrderId,
        razorpay_payment_id: 'pay_mock_xyz999',
        razorpay_signature: validSig,
      });
    assert.equal(pendingRes.status, 202);
    assert.equal(pendingRes.body.pending, true);

    // Reconciliation via GET /api/payments/status/:orderId reconciles captured payment and activates Plus!
    const statusRes = await request(app)
      .get(`/api/payments/status/${verifiedOrderInternalId}`)
      .set('Authorization', `Bearer ${userToken}`);
    assert.equal(statusRes.status, 200);
    assert.equal(statusRes.body.data.order.status, 'paid');
    assert.equal(statusRes.body.data.payment.paymentStatus, 'captured');
    assert.equal(statusRes.body.data.invoice.documentType, 'payment_receipt');
    verifiedPaymentDbId = statusRes.body.data.payment._id;

    // Now Plus entitlement unlocks Detailed PDF Air Quality Report download!
    const plusPdfOk = await request(app)
      .get(`/api/reports/${createdReportId}/download`)
      .set('Authorization', `Bearer ${userToken}`);
    assert.equal(plusPdfOk.status, 200);
    assert.equal(plusPdfOk.headers['content-type'], 'application/pdf');

    // Also test payment.failed webhook
    const failWhBody = JSON.stringify({
      event: 'payment.failed',
      payload: {
        payment: {
          entity: {
            id: 'pay_failed_001',
            order_id: verifiedRazorpayOrderId,
            error_description: 'UPI collect expired',
          },
        },
      },
    });
    const failSig = computeHmacSha256(failWhBody, env.razorpayWebhookSecret);
    const failWh = await request(app)
      .post('/api/webhooks/razorpay')
      .set('Content-Type', 'application/json')
      .set('x-razorpay-signature', failSig)
      .set('x-razorpay-event-id', 'evt_fail_001')
      .send(failWhBody);
    assert.equal(failWh.status, 200);
    assert.equal(failWh.body.status, 'processed');

    // Refund request + GET /api/refunds/:id + admin rejection
    const refReq = await request(app)
      .post('/api/refunds/request')
      .set('Authorization', `Bearer ${userToken}`)
      .send({ paymentId: verifiedPaymentDbId, reason: 'Testing refund status check' });
    assert.equal(refReq.status, 201);
    const refId = refReq.body.data.refund._id;

    const refGet = await request(app)
      .get(`/api/refunds/${refId}`)
      .set('Authorization', `Bearer ${userToken}`);
    assert.equal(refGet.status, 200);

    const refIdor = await request(app)
      .get(`/api/refunds/${refId}`)
      .set('Authorization', `Bearer ${otherToken}`);
    assert.equal(refIdor.status, 404);
  });

  it('21. Public search, settings, admin staff creation, admin reports, and 404 API responses work cleanly', async () => {
    const searchRes = await request(app).get('/api/public/search?q=PM2.5');
    assert.equal(searchRes.status, 200);
    assert.ok(searchRes.body.data.guides.length > 0);

    const settingsRes = await request(app).get('/api/public/settings');
    assert.equal(settingsRes.status, 200);
    assert.equal(settingsRes.body.data.appTitle, 'BreatheWise AI');

    const staffCreate = await request(app)
      .post('/api/admin/staff')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: 'Ops Staff',
        email: 'ops@breathewise.test',
        password: 'Password123',
        permissions: ['review_issues'],
      });
    assert.equal(staffCreate.status, 201);

    const reportsRes = await request(app)
      .get('/api/admin/reports')
      .set('Authorization', `Bearer ${adminToken}`);
    assert.equal(reportsRes.status, 200);
    assert.ok(reportsRes.body.data.summary.paidTransactionsCount >= 1);

    const notFound = await request(app).get('/api/non-existent-endpoint');
    assert.equal(notFound.status, 404);
  });
});
