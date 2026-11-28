import Razorpay from 'razorpay';
import { env, resolveRazorpayCredentials } from '../../config/env.js';
import { computeHmacSha256, safeTimingEqualHex } from '../../utils/crypto.js';
import { AppError } from '../../utils/asyncHandler.js';

let razorpayOverride = null;
const razorpayClientCache = new Map();
const razorpayStats = {
  lastSuccessAt: null,
  lastError: null,
  lastModeUsed: null,
};

export function setRazorpayClientOverride(client) {
  razorpayOverride = client;
}

export function clearRazorpayClientCache() {
  razorpayClientCache.clear();
}

export function getRazorpayProviderStatus() {
  const creds = resolveRazorpayCredentials();
  return {
    provider: 'razorpay',
    label: 'Razorpay Payment Gateway',
    configured: creds.configured,
    mode: creds.mode,
    testConfigured: creds.testConfigured,
    liveConfigured: creds.liveConfigured,
    webhookConfigured: Boolean(creds.webhookSecret),
    lastSuccessAt: razorpayStats.lastSuccessAt,
    lastError: razorpayStats.lastError,
    lastModeUsed: razorpayStats.lastModeUsed || creds.mode,
  };
}

export function recordRazorpayGatewayResult({ success, mode, error = null }) {
  razorpayStats.lastModeUsed = mode || resolveRazorpayCredentials().mode;
  if (success) {
    razorpayStats.lastSuccessAt = new Date().toISOString();
    razorpayStats.lastError = null;
  } else if (error) {
    razorpayStats.lastError = String(error);
  }
}

export function isRazorpayConfigured(requestedMode = null) {
  return resolveRazorpayCredentials(requestedMode).configured;
}

export function getRazorpayPublicConfig() {
  const creds = resolveRazorpayCredentials();
  return {
    configured: creds.configured,
    keyId: creds.keyId || null,
    mode: creds.mode,
    liveEnabled: creds.mode === 'live',
    testConfigured: creds.testConfigured,
    liveConfigured: creds.liveConfigured,
    subscriptionsEnabled: env.razorpaySubscriptionsEnabled && creds.configured,
    upiSupported: true,
    configuredUpiId: creds.upiId || null,
  };
}

export function getRazorpayClient(requestedMode = null) {
  const creds = resolveRazorpayCredentials(requestedMode);
  if (!creds.configured) {
    const activeFallback = requestedMode ? resolveRazorpayCredentials() : null;
    if (requestedMode && activeFallback?.configured) {
      throw new AppError(
        `This transaction belongs to Razorpay ${requestedMode} mode, but active credentials are configured for ${activeFallback.mode} mode.`,
        409,
        'RAZORPAY_MODE_MISMATCH'
      );
    }
    throw new AppError(
      'Razorpay credentials are not configured on the server. Free Plan features remain fully available.',
      503,
      'RAZORPAY_NOT_CONFIGURED'
    );
  }

  if (razorpayOverride) {
    return razorpayOverride;
  }

  const cacheKey = `${creds.keyId}:${computeHmacSha256(creds.keySecret, 'rzp_instance_key')}`;
  if (!razorpayClientCache.has(cacheKey)) {
    razorpayClientCache.set(
      cacheKey,
      new Razorpay({
        key_id: creds.keyId,
        key_secret: creds.keySecret,
      })
    );
  }
  return razorpayClientCache.get(cacheKey);
}

export function verifyCheckoutSignature({
  razorpayOrderId,
  razorpayPaymentId,
  razorpaySignature,
  mode = null,
}) {
  const creds = resolveRazorpayCredentials(mode);
  const secret = creds.keySecret || env.razorpayKeySecret;
  if (!secret) {
    return false;
  }
  const body = `${razorpayOrderId}|${razorpayPaymentId}`;
  const expected = computeHmacSha256(body, secret);
  return safeTimingEqualHex(expected, razorpaySignature);
}

export function verifyWebhookSignature(rawBodyBufferOrString, headerSignature, mode = null) {
  if (!headerSignature) {
    return false;
  }
  const payload = Buffer.isBuffer(rawBodyBufferOrString)
    ? rawBodyBufferOrString
    : Buffer.from(String(rawBodyBufferOrString || ''), 'utf8');

  const creds = resolveRazorpayCredentials(mode);
  const secrets = new Set(
    [
      creds.webhookSecret,
      env.razorpayWebhookSecret,
      !mode && env.razorpayMode === 'auto' ? env.razorpayTestWebhookSecret : '',
      !mode && env.razorpayMode === 'auto' ? env.razorpayLiveWebhookSecret : '',
    ]
      .map((s) => String(s || '').trim())
      .filter(Boolean)
  );

  if (secrets.size === 0) {
    return false;
  }

  for (const secret of secrets) {
    const expected = computeHmacSha256(payload, secret);
    if (safeTimingEqualHex(expected, headerSignature)) {
      return true;
    }
  }
  return false;
}
