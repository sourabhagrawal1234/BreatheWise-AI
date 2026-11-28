import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
dotenv.config({ path: path.resolve(__dirname, '../.env') });

const INSECURE_JWT_PLACEHOLDERS = new Set([
  '',
  'dev_only_breathewise_jwt_secret_change_me',
  'change_me_to_a_long_random_secret_in_production',
  'secret',
  'jwt_secret',
]);

export const env = {
  port: Number(process.env.PORT) || 5000,
  nodeEnv: process.env.NODE_ENV || 'development',
  clientUrl: process.env.CLIENT_URL || 'http://localhost:5173',
  mongodbUri: process.env.MONGODB_URI || '',
  useMemoryDb: process.env.USE_MEMORY_DB === 'true',
  mongomsVersion: process.env.MONGOMS_VERSION || '',
  mongomsSystemBinary: process.env.MONGOMS_SYSTEM_BINARY || '',
  jwtSecret:
    process.env.JWT_SECRET ||
    (process.env.NODE_ENV === 'production' ? '' : 'dev_only_breathewise_jwt_secret_change_me'),
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
  geminiApiKey: process.env.GEMINI_API_KEY || '',
  geminiModel: process.env.GEMINI_MODEL || 'gemini-2.5-flash',
  openaqApiKey: process.env.OPENAQ_API_KEY || '',
  dataGovInApiKey: process.env.DATA_GOV_IN_API_KEY || '',
  cpcbResourceId: process.env.CPCB_RESOURCE_ID || '3b01bcb8-0b14-4abf-b6f2-c1bfd384ba69',
  razorpayKeyId: process.env.RAZORPAY_KEY_ID || '',
  razorpayKeySecret: process.env.RAZORPAY_KEY_SECRET || '',
  razorpayWebhookSecret: process.env.RAZORPAY_WEBHOOK_SECRET || '',
  razorpayTestKeyId: process.env.RAZORPAY_TEST_KEY_ID || '',
  razorpayTestKeySecret: process.env.RAZORPAY_TEST_KEY_SECRET || '',
  razorpayTestWebhookSecret: process.env.RAZORPAY_TEST_WEBHOOK_SECRET || '',
  razorpayLiveKeyId: process.env.RAZORPAY_LIVE_KEY_ID || '',
  razorpayLiveKeySecret: process.env.RAZORPAY_LIVE_KEY_SECRET || '',
  razorpayLiveWebhookSecret: process.env.RAZORPAY_LIVE_WEBHOOK_SECRET || '',
  razorpayUpiId: process.env.RAZORPAY_UPI_ID || '',
  razorpayTestUpiId: process.env.RAZORPAY_TEST_UPI_ID || '',
  razorpayLiveUpiId: process.env.RAZORPAY_LIVE_UPI_ID || '',
  razorpayMode: (process.env.RAZORPAY_MODE || 'auto').toLowerCase(),
  razorpayLiveEnabled: process.env.RAZORPAY_LIVE_ENABLED === 'true',
  razorpaySubscriptionsEnabled: process.env.RAZORPAY_SUBSCRIPTIONS_ENABLED === 'true',
  weatherProvider: process.env.WEATHER_PROVIDER || 'open-meteo',
  freshnessFreshMinutes: Number(process.env.FRESHNESS_FRESH_MINUTES) || 90,
  freshnessDelayedMinutes: Number(process.env.FRESHNESS_DELAYED_MINUTES) || 360,
  freshnessStaleMinutes: Number(process.env.FRESHNESS_STALE_MINUTES) || 1440,
  merchantLegalName: process.env.MERCHANT_LEGAL_NAME || 'BreatheWise AI Project',
  merchantAddress: process.env.MERCHANT_ADDRESS || '',
  merchantGstin: process.env.MERCHANT_GSTIN || '',
  taxRatePercent: Number(process.env.TAX_RATE_PERCENT) || 0,
};

export function validateProductionEnv() {
  if (env.nodeEnv !== 'production') {
    return;
  }
  const missingOrUnsafe = [];
  if (!env.mongodbUri) {
    missingOrUnsafe.push('MONGODB_URI is required in production');
  }
  if (!env.jwtSecret || INSECURE_JWT_PLACEHOLDERS.has(env.jwtSecret) || env.jwtSecret.length < 32) {
    missingOrUnsafe.push('JWT_SECRET must be a unique cryptographically strong secret (at least 32 characters) in production');
  }
  if (missingOrUnsafe.length > 0) {
    throw new Error(`Invalid production configuration: ${missingOrUnsafe.join('; ')}`);
  }
}

export function detectRazorpayKeyMode(keyId = '', fallback = 'test') {
  const clean = String(keyId || '').trim();
  if (clean.startsWith('rzp_live_')) return 'live';
  if (clean.startsWith('rzp_test_')) return 'test';
  return fallback === 'live' ? 'live' : 'test';
}

export function resolveRazorpayCredentials(requestedMode = null) {
  const configuredMode = String(env.razorpayMode || 'auto').trim().toLowerCase();
  const normalizedRequested =
    requestedMode === 'test' || requestedMode === 'live' ? requestedMode : null;
  const desiredMode =
    normalizedRequested ||
    (configuredMode === 'test' || configuredMode === 'live' ? configuredMode : 'auto');

  const primaryKeyId = String(env.razorpayKeyId || '').trim();
  const primarySecret = String(env.razorpayKeySecret || '').trim();
  const primaryWebhook = String(env.razorpayWebhookSecret || '').trim();
  const primaryConfigured = Boolean(primaryKeyId && primarySecret);
  const primaryMode = primaryConfigured
    ? detectRazorpayKeyMode(primaryKeyId, desiredMode === 'live' ? 'live' : 'test')
    : null;

  const testKeyId = String(env.razorpayTestKeyId || '').trim();
  const testSecret = String(env.razorpayTestKeySecret || '').trim();
  const testWebhook = String(env.razorpayTestWebhookSecret || '').trim();
  const testConfigured = Boolean(testKeyId && testSecret);

  const liveKeyId = String(env.razorpayLiveKeyId || '').trim();
  const liveSecret = String(env.razorpayLiveKeySecret || '').trim();
  const liveWebhook = String(env.razorpayLiveWebhookSecret || '').trim();
  const liveConfigured = Boolean(liveKeyId && liveSecret);

  let selected = null;

  if (desiredMode === 'live') {
    if (liveConfigured) {
      selected = {
        configured: true,
        mode: detectRazorpayKeyMode(liveKeyId, 'live'),
        keyId: liveKeyId,
        keySecret: liveSecret,
        webhookSecret: liveWebhook || primaryWebhook,
        upiId: String(env.razorpayLiveUpiId || env.razorpayUpiId || '').trim(),
      };
    } else if (primaryConfigured && (!normalizedRequested || primaryMode === 'live')) {
      // Automatically respect rzp_test_ vs rzp_live_ prefix on primary credentials
      selected = {
        configured: true,
        mode: primaryMode,
        keyId: primaryKeyId,
        keySecret: primarySecret,
        webhookSecret:
          (primaryMode === 'live' ? liveWebhook : testWebhook) || primaryWebhook,
        upiId: String(
          (primaryMode === 'live' ? env.razorpayLiveUpiId : env.razorpayTestUpiId) ||
            env.razorpayUpiId ||
            ''
        ).trim(),
      };
    }
  } else if (desiredMode === 'test') {
    if (testConfigured) {
      selected = {
        configured: true,
        mode: detectRazorpayKeyMode(testKeyId, 'test'),
        keyId: testKeyId,
        keySecret: testSecret,
        webhookSecret: testWebhook || primaryWebhook,
        upiId: String(env.razorpayTestUpiId || env.razorpayUpiId || '').trim(),
      };
    } else if (primaryConfigured && (!normalizedRequested || primaryMode === 'test')) {
      // If user put rzp_live_ in primary RAZORPAY_KEY_ID even when RAZORPAY_MODE=test was left in .env, switch seamlessly to live!
      selected = {
        configured: true,
        mode: primaryMode,
        keyId: primaryKeyId,
        keySecret: primarySecret,
        webhookSecret:
          (primaryMode === 'live' ? liveWebhook : testWebhook) || primaryWebhook,
        upiId: String(
          (primaryMode === 'live' ? env.razorpayLiveUpiId : env.razorpayTestUpiId) ||
            env.razorpayUpiId ||
            ''
        ).trim(),
      };
    }
  }

  if (!selected && primaryConfigured) {
    selected = {
      configured: true,
      mode: primaryMode,
      keyId: primaryKeyId,
      keySecret: primarySecret,
      webhookSecret:
        (primaryMode === 'live' ? liveWebhook : testWebhook) || primaryWebhook,
      upiId: String(
        (primaryMode === 'live' ? env.razorpayLiveUpiId : env.razorpayTestUpiId) ||
          env.razorpayUpiId ||
          ''
      ).trim(),
    };
  }

  if (!selected) {
    if (env.nodeEnv === 'production') {
      if (liveConfigured) {
        selected = {
          configured: true,
          mode: detectRazorpayKeyMode(liveKeyId, 'live'),
          keyId: liveKeyId,
          keySecret: liveSecret,
          webhookSecret: liveWebhook || primaryWebhook,
          upiId: String(env.razorpayLiveUpiId || env.razorpayUpiId || '').trim(),
        };
      } else if (testConfigured) {
        selected = {
          configured: true,
          mode: detectRazorpayKeyMode(testKeyId, 'test'),
          keyId: testKeyId,
          keySecret: testSecret,
          webhookSecret: testWebhook || primaryWebhook,
          upiId: String(env.razorpayTestUpiId || env.razorpayUpiId || '').trim(),
        };
      }
    } else if (testConfigured) {
      selected = {
        configured: true,
        mode: detectRazorpayKeyMode(testKeyId, 'test'),
        keyId: testKeyId,
        keySecret: testSecret,
        webhookSecret: testWebhook || primaryWebhook,
        upiId: String(env.razorpayTestUpiId || env.razorpayUpiId || '').trim(),
      };
    } else if (liveConfigured) {
      selected = {
        configured: true,
        mode: detectRazorpayKeyMode(liveKeyId, 'live'),
        keyId: liveKeyId,
        keySecret: liveSecret,
        webhookSecret: liveWebhook || primaryWebhook,
        upiId: String(env.razorpayLiveUpiId || env.razorpayUpiId || '').trim(),
      };
    }
  }

  if (!selected) {
    return {
      configured: false,
      mode: desiredMode === 'live' ? 'live' : 'test',
      keyId: '',
      keySecret: '',
      webhookSecret: primaryWebhook || testWebhook || liveWebhook || '',
      upiId: String(env.razorpayUpiId || '').trim(),
      testConfigured: false,
      liveConfigured: false,
    };
  }

  return {
    ...selected,
    testConfigured: testConfigured || (primaryConfigured && primaryMode === 'test'),
    liveConfigured: liveConfigured || (primaryConfigured && primaryMode === 'live'),
  };
}

export function getProviderConfigStatus() {
  const razorpay = resolveRazorpayCredentials();
  return {
    database: Boolean(env.mongodbUri),
    cpcb: Boolean(env.dataGovInApiKey),
    openaq: Boolean(env.openaqApiKey),
    openMeteo: env.weatherProvider === 'open-meteo',
    gemini: Boolean(env.geminiApiKey),
    razorpay: razorpay.configured,
    razorpayWebhook: Boolean(razorpay.webhookSecret),
    razorpaySubscriptions: env.razorpaySubscriptionsEnabled && razorpay.configured,
  };
}
