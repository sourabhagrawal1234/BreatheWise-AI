import { Plan } from '../models/Plan.js';
import { Order } from '../models/Order.js';
import { Payment } from '../models/Payment.js';
import { Subscription } from '../models/Subscription.js';
import { Refund } from '../models/Refund.js';
import { Invoice } from '../models/Invoice.js';
import { WebhookEvent } from '../models/WebhookEvent.js';
import { Coupon } from '../models/Coupon.js';
import { User } from '../models/User.js';
import { env, resolveRazorpayCredentials } from '../config/env.js';
import { asyncHandler, AppError } from '../utils/asyncHandler.js';
import { generateRandomToken } from '../utils/crypto.js';
import { recordAuditLog } from '../utils/auditLogger.js';
import {
  getRazorpayClient,
  getRazorpayPublicConfig,
  isRazorpayConfigured,
  recordRazorpayGatewayResult,
  verifyCheckoutSignature,
  verifyWebhookSignature,
} from '../services/payment/razorpayService.js';
import {
  fulfillCapturedPayment,
  recordAuthorizedPayment,
  applyConfirmedRefundEffects,
  recordFailedPayment,
} from '../services/payment/paymentFulfillmentService.js';
import { streamInvoicePdf } from '../services/invoice/pdfInvoiceService.js';
import { getUserEntitlements } from '../services/subscription/entitlementService.js';

export const listPlans = asyncHandler(async (_req, res) => {
  const plans = await Plan.find({ isActive: true }).sort({ amountPaise: 1 }).lean();
  res.json({
    success: true,
    data: {
      plans,
      razorpay: getRazorpayPublicConfig(),
      taxConfigured: Boolean(env.merchantGstin) && env.taxRatePercent > 0,
      taxRatePercent: env.merchantGstin ? env.taxRatePercent : 0,
    },
  });
});

/**
 * Compute authoritative server-side INR paise pricing after coupon and GST/tax rules.
 */
async function calculateServerOrderPricing(plan, couponCode) {
  const baseAmountPaise = plan.amountPaise;
  let discountPaise = 0;
  let appliedCoupon = '';

  if (couponCode) {
    const coupon = await Coupon.findOne({ code: couponCode.toUpperCase(), isActive: true });
    const now = new Date();
    if (
      !coupon ||
      (coupon.validFrom && coupon.validFrom > now) ||
      (coupon.validUntil && coupon.validUntil < now) ||
      coupon.usedCount >= coupon.usageLimit
    ) {
      throw new AppError('Coupon code is invalid or expired', 400, 'INVALID_COUPON');
    }
    discountPaise =
      coupon.discountType === 'percent'
        ? Math.floor((baseAmountPaise * coupon.discountValue) / 100)
        : Math.min(baseAmountPaise - 100, coupon.discountValue);
    appliedCoupon = coupon.code;
  }

  const netPaise = Math.max(100, baseAmountPaise - discountPaise);
  const taxPaise =
    env.merchantGstin && env.taxRatePercent > 0
      ? Math.round((netPaise * env.taxRatePercent) / 100)
      : 0;

  return {
    baseAmountPaise,
    discountPaise,
    appliedCoupon,
    taxPaise,
    totalPayablePaise: netPaise + taxPaise,
  };
}

/**
 * Translate Razorpay SDK order creation errors into user-safe operational errors.
 */
function buildRazorpayOrderFailure(err, mode) {
  const rawDesc = err?.error?.description || err?.message || '';
  const isAuthFailure = err?.statusCode === 401 || /authentication failed/i.test(rawDesc);
  const isNetworkFailure =
    /reading 'status'|ENOTFOUND|ECONNREFUSED|ECONNRESET|ETIMEDOUT|network/i.test(rawDesc);
  const friendlyMessage = isAuthFailure
    ? `Razorpay rejected your ${mode} Key ID or Key Secret (Authentication failed). Copy a fresh matching key pair from Razorpay Dashboard into backend/.env and restart the server.`
    : isNetworkFailure
      ? 'Unable to connect to Razorpay gateway servers. Check your internet connection and try again.'
      : rawDesc || 'Payment gateway failed to create checkout order.';
  const statusCode = err?.code === 'ECONNABORTED' || /timeout/i.test(rawDesc) ? 504 : 502;
  return {
    friendlyMessage,
    statusCode,
    code: isAuthFailure ? 'GATEWAY_AUTH_FAILED' : 'GATEWAY_ORDER_FAILED',
  };
}

export const createOrder = asyncHandler(async (req, res) => {
  const { planSlug, couponCode } = req.body;
  const plan = await Plan.findOne({ slug: planSlug, isActive: true });
  if (!plan) {
    throw new AppError('Selected membership plan is unavailable', 404, 'PLAN_NOT_FOUND');
  }
  if (plan.amountPaise <= 0 || plan.tier === 'FREE') {
    throw new AppError('Free Plan does not require checkout.', 400, 'FREE_PLAN_NO_CHECKOUT');
  }

  const { baseAmountPaise, discountPaise, appliedCoupon, taxPaise, totalPayablePaise } =
    await calculateServerOrderPricing(plan, couponCode);

  const activeGateway = resolveRazorpayCredentials();
  const razorpay = getRazorpayClient();
  const internalOrderId = `BWO-${Date.now()}-${generateRandomToken(4).toUpperCase()}`;

  let rzOrder;
  try {
    rzOrder = await razorpay.orders.create({
      amount: totalPayablePaise,
      currency: 'INR',
      receipt: internalOrderId,
      notes: {
        internalOrderId,
        userId: req.user._id.toString(),
        planSlug: plan.slug,
        gatewayMode: activeGateway.mode,
      },
    });
    recordRazorpayGatewayResult({ success: true, mode: activeGateway.mode });
  } catch (err) {
    const mapped = buildRazorpayOrderFailure(err, activeGateway.mode);
    recordRazorpayGatewayResult({
      success: false,
      mode: activeGateway.mode,
      error: mapped.friendlyMessage,
    });
    throw new AppError(mapped.friendlyMessage, mapped.statusCode, mapped.code);
  }

  const order = await Order.create({
    userId: req.user._id,
    planId: plan._id,
    planSnapshot: {
      name: plan.name,
      slug: plan.slug,
      tier: plan.tier,
      interval: plan.interval,
      durationDays: plan.durationDays,
      baseAmountPaise,
    },
    couponCode: appliedCoupon,
    discountPaise,
    taxPaise,
    internalOrderId,
    razorpayOrderId: rzOrder.id,
    amountPaise: totalPayablePaise,
    currency: 'INR',
    gatewayMode: activeGateway.mode,
    status: 'created',
  });

  await recordAuditLog({
    actor: req.user,
    action: 'payment_order_created',
    resource: 'Order',
    resourceId: order._id,
    metadata: {
      internalOrderId,
      razorpayOrderId: rzOrder.id,
      amountPaise: totalPayablePaise,
      gatewayMode: order.gatewayMode,
    },
    ipAddress: req.ip,
  });

  res.status(201).json({
    success: true,
    data: {
      order: {
        id: order._id,
        internalOrderId: order.internalOrderId,
        razorpayOrderId: order.razorpayOrderId,
        amountPaise: order.amountPaise,
        discountPaise: order.discountPaise,
        taxPaise: order.taxPaise,
        currency: order.currency,
        gatewayMode: order.gatewayMode,
        planSnapshot: order.planSnapshot,
      },
      razorpayKeyId: activeGateway.keyId,
      razorpayMode: activeGateway.mode,
      razorpayUpiId: activeGateway.upiId || null,
      customer: {
        name: req.user.name,
        email: req.user.email,
      },
    },
  });
});

/**
 * Records a failed payment audit trail and throws an INVALID_SIGNATURE error.
 * Called when the HMAC checkout signature does not match.
 */
async function rejectInvalidSignature({ order, razorpay_payment_id, razorpay_order_id, user, ipAddress }) {
  await recordFailedPayment({
    order,
    razorpayPaymentId: razorpay_payment_id,
    razorpayOrderId: razorpay_order_id,
    reason: 'Invalid Razorpay signature',
  });
  await recordAuditLog({
    actor: user,
    action: 'payment_signature_invalid',
    resource: 'Order',
    resourceId: order._id,
    result: 'denied',
    ipAddress,
  });
  throw new AppError('Payment signature verification failed', 400, 'INVALID_SIGNATURE');
}

/**
 * Fetches the Razorpay payment record, validates amount/currency match, and returns
 * the payment method type. Throws AppError for mismatches or gateway failures.
 * Returns null if the gateway is unreachable (non-AppError), so the caller can mark
 * the order pending_verification.
 * @returns {{ paymentMethodType: string } | null}
 */
async function fetchAndValidateGatewayPayment({
  orderMode,
  order,
  razorpay_payment_id,
  razorpay_order_id,
  res,
}) {
  const razorpay = getRazorpayClient(orderMode);
  const rzPayment = await razorpay.payments.fetch(razorpay_payment_id);
  recordRazorpayGatewayResult({ success: true, mode: orderMode });
  const paymentMethodType = rzPayment.method || 'razorpay';

  if (
    rzPayment.order_id !== order.razorpayOrderId ||
    Number(rzPayment.amount) !== order.amountPaise ||
    (rzPayment.currency && rzPayment.currency !== order.currency)
  ) {
    throw new AppError('Payment details do not match server order', 400, 'PAYMENT_AMOUNT_MISMATCH');
  }

  if (rzPayment.status === 'failed') {
    await recordFailedPayment({
      order,
      razorpayPaymentId: razorpay_payment_id,
      razorpayOrderId: razorpay_order_id,
      reason: rzPayment.error_description || 'Payment failed at gateway',
    });
    throw new AppError('Payment failed at payment gateway', 400, 'PAYMENT_FAILED');
  }

  if (rzPayment.status !== 'captured') {
    await recordAuthorizedPayment({
      order,
      razorpayPaymentId: razorpay_payment_id,
      razorpayOrderId: razorpay_order_id,
      paymentMethodType,
    });
    res.status(202).json({
      success: true,
      pending: true,
      data: {
        order,
        message: 'Payment is authorized and awaiting final capture confirmation from gateway.',
      },
    });
    return null; // Response already sent
  }

  return { paymentMethodType };
}

export const verifyPayment = asyncHandler(async (req, res) => {
  const { internalOrderId, razorpay_order_id, razorpay_payment_id, razorpay_signature } = req.body;

  const order = await Order.findOne({ internalOrderId, userId: req.user._id });
  if (!order) {
    throw new AppError('Order not found for this account', 404, 'ORDER_NOT_FOUND');
  }

  if (order.razorpayOrderId !== razorpay_order_id) {
    throw new AppError('Order reference mismatch', 400, 'ORDER_MISMATCH');
  }

  const orderMode = order.gatewayMode || null;
  const isSignatureValid = verifyCheckoutSignature({
    razorpayOrderId: razorpay_order_id,
    razorpayPaymentId: razorpay_payment_id,
    razorpaySignature: razorpay_signature,
    mode: orderMode,
  });

  if (!isSignatureValid) {
    await rejectInvalidSignature({
      order,
      razorpay_payment_id,
      razorpay_order_id,
      user: req.user,
      ipAddress: req.ip,
    });
  }

  // Server-side verification with Razorpay Payments API to confirm captured/authorized state
  let paymentMethodType = 'razorpay';
  try {
    const result = await fetchAndValidateGatewayPayment({
      orderMode,
      order,
      razorpay_payment_id,
      razorpay_order_id,
      res,
    });
    if (!result) return; // 202 already sent for authorized/non-captured state
    paymentMethodType = result.paymentMethodType;
  } catch (err) {
    if (err instanceof AppError) throw err;
    order.status = 'pending_verification';
    await order.save();
    return res.status(202).json({
      success: true,
      pending: true,
      data: {
        order,
        message: 'Unable to confirm payment immediately; order marked pending verification.',
      },
    });
  }

  const fulfilled = await fulfillCapturedPayment({
    order,
    user: req.user,
    razorpayPaymentId: razorpay_payment_id,
    razorpayOrderId: razorpay_order_id,
    paymentMethodType,
  });

  await recordAuditLog({
    actor: req.user,
    action: 'payment_verified',
    resource: 'Payment',
    resourceId: fulfilled.payment._id,
    metadata: { razorpayPaymentId: razorpay_payment_id, orderId: order._id },
    ipAddress: req.ip,
  });

  res.json({
    success: true,
    data: {
      payment: fulfilled.payment,
      subscription: fulfilled.subscription,
      invoice: fulfilled.invoice,
      order: fulfilled.order,
    },
  });
});

export const getOrderStatus = asyncHandler(async (req, res) => {
  const order = await Order.findOne({
    $or: [{ internalOrderId: req.params.orderId }, { razorpayOrderId: req.params.orderId }],
    userId: req.user._id,
  }).lean();

  if (!order) {
    throw new AppError('Order not found', 404, 'ORDER_NOT_FOUND');
  }

  // Reconcile pending order against Razorpay Orders/Payments API if configured
  if (order.status === 'pending_verification' && order.razorpayOrderId) {
    try {
      const razorpay = getRazorpayClient(order.gatewayMode || null);
      const rzOrderPayments = await razorpay.orders.fetchPayments(order.razorpayOrderId);
      recordRazorpayGatewayResult({ success: true, mode: order.gatewayMode || null });
      const captured = (rzOrderPayments?.items || []).find((p) => p.status === 'captured');
      if (captured) {
        const orderDoc = await Order.findById(order._id);
        await fulfillCapturedPayment({
          order: orderDoc,
          user: req.user,
          razorpayPaymentId: captured.id,
          razorpayOrderId: order.razorpayOrderId,
          paymentMethodType: captured.method || 'razorpay',
        });
      }
    } catch {
      // Leave pending if gateway unreachable
    }
  }

  const refreshedOrder = await Order.findById(order._id).lean();
  const payment = await Payment.findOne({ orderId: order._id }).sort({ createdAt: -1 }).lean();
  const invoice = payment ? await Invoice.findOne({ paymentId: payment._id }).lean() : null;

  res.json({
    success: true,
    data: {
      order: refreshedOrder,
      payment,
      invoice,
    },
  });
});

function assertWebhookSignatureMatchesOrderMode(rawBody, signature, mode) {
  if (mode && !verifyWebhookSignature(rawBody, signature, mode)) {
    throw new AppError('Webhook signature does not match order gateway mode', 400, 'INVALID_WEBHOOK_MODE');
  }
}

async function processPaymentAuthorizedWebhook(payload, rawBody, signature) {
  const paymentEntity = payload?.payload?.payment?.entity;
  const rzOrderId = paymentEntity?.order_id;
  const rzPaymentId = paymentEntity?.id;
  const order = rzOrderId ? await Order.findOne({ razorpayOrderId: rzOrderId }) : null;
  if (!order || !rzPaymentId) {
    return { processingStatus: 'ignored_unhandled', resultText: '', relatedPaymentId: null };
  }
  assertWebhookSignatureMatchesOrderMode(rawBody, signature, order.gatewayMode);
  const authPayment = await recordAuthorizedPayment({
    order,
    razorpayPaymentId: rzPaymentId,
    razorpayOrderId: rzOrderId,
    paymentMethodType: paymentEntity?.method || 'razorpay',
  });
  return {
    processingStatus: 'processed',
    resultText: `Recorded authorized payment (pending capture) for ${order.internalOrderId}`,
    relatedPaymentId: authPayment._id,
  };
}

async function processPaymentCapturedWebhook(payload, rawBody, signature) {
  const paymentEntity = payload?.payload?.payment?.entity;
  const orderEntity = payload?.payload?.order?.entity;
  const rzOrderId = paymentEntity?.order_id || orderEntity?.id;
  const rzPaymentId = paymentEntity?.id;
  const order = rzOrderId ? await Order.findOne({ razorpayOrderId: rzOrderId }) : null;
  if (!order || !rzPaymentId) {
    return { processingStatus: 'ignored_unhandled', resultText: 'Matching order not found', relatedPaymentId: null };
  }
  assertWebhookSignatureMatchesOrderMode(rawBody, signature, order.gatewayMode);
  if (paymentEntity?.amount !== undefined && Number(paymentEntity.amount) !== order.amountPaise) {
    throw new AppError('Webhook payment amount does not match server order amount', 400, 'PAYMENT_AMOUNT_MISMATCH');
  }
  const user = await User.findById(order.userId).lean();
  const fulfilled = await fulfillCapturedPayment({
    order,
    user,
    razorpayPaymentId: rzPaymentId,
    razorpayOrderId: rzOrderId,
    paymentMethodType: paymentEntity?.method || 'razorpay',
  });
  return {
    processingStatus: 'processed',
    resultText: `Fulfilled order ${order.internalOrderId}`,
    relatedPaymentId: fulfilled.payment._id,
  };
}

async function processPaymentFailedWebhook(payload, rawBody, signature) {
  const paymentEntity = payload?.payload?.payment?.entity;
  const order = paymentEntity?.order_id
    ? await Order.findOne({ razorpayOrderId: paymentEntity.order_id })
    : null;
  if (!order) {
    return { processingStatus: 'ignored_unhandled', resultText: '', relatedPaymentId: null };
  }
  assertWebhookSignatureMatchesOrderMode(rawBody, signature, order.gatewayMode);
  const failed = await recordFailedPayment({
    order,
    razorpayPaymentId: paymentEntity.id,
    razorpayOrderId: paymentEntity.order_id,
    reason: paymentEntity.error_description || 'Payment failed webhook',
  });
  return { processingStatus: 'processed', resultText: 'Recorded failed payment', relatedPaymentId: failed._id };
}

async function processRefundWebhookEvent(eventType, payload) {
  const refundEntity = payload?.payload?.refund?.entity;
  const rzRefundId = refundEntity?.id;
  const refundDoc = rzRefundId ? await Refund.findOne({ razorpayRefundId: rzRefundId }) : null;
  if (!refundDoc) {
    return { processingStatus: 'ignored_unhandled', resultText: '', relatedPaymentId: null };
  }
  const payment = await Payment.findById(refundDoc.paymentId);
  const relatedPaymentId = payment?._id || null;
  if (eventType === 'refund.processed' && payment) {
    refundDoc.gatewayStatus = 'processed';
    await applyConfirmedRefundEffects({
      refund: refundDoc,
      payment,
      note: `Confirmed via Razorpay webhook (${rzRefundId})`,
    });
    return { processingStatus: 'processed', resultText: `Confirmed refund ${rzRefundId}`, relatedPaymentId };
  }
  if (eventType === 'refund.failed') {
    refundDoc.gatewayStatus = 'failed';
    refundDoc.status = 'failed';
    refundDoc.statusHistory.push({
      status: 'failed',
      note: `Gateway refund failed (${rzRefundId})`,
    });
    await refundDoc.save();
    return { processingStatus: 'processed', resultText: `Marked refund failed (${rzRefundId})`, relatedPaymentId };
  }
  return { processingStatus: 'ignored_unhandled', resultText: '', relatedPaymentId };
}

export const handleRazorpayWebhook = asyncHandler(async (req, res) => {
  const signature = req.headers['x-razorpay-signature'];
  const rawBody = req.rawBody;

  if (!verifyWebhookSignature(rawBody, signature)) {
    return res.status(400).json({ success: false, error: { message: 'Invalid webhook signature' } });
  }

  const payload = req.body;
  const eventType = payload?.event || 'unknown';
  const eventId =
    req.headers['x-razorpay-event-id'] ||
    `${eventType}:${payload?.payload?.payment?.entity?.id || payload?.payload?.order?.entity?.id || Date.now()}`;

  const existingEvent = await WebhookEvent.findOne({ eventId });
  if (existingEvent) {
    return res.json({ success: true, status: 'duplicate_ignored' });
  }

  let outcome = { processingStatus: 'ignored_unhandled', resultText: '', relatedPaymentId: null };
  try {
    if (eventType === 'payment.authorized') {
      outcome = await processPaymentAuthorizedWebhook(payload, rawBody, signature);
    } else if (eventType === 'payment.captured' || eventType === 'order.paid') {
      outcome = await processPaymentCapturedWebhook(payload, rawBody, signature);
    } else if (eventType === 'payment.failed') {
      outcome = await processPaymentFailedWebhook(payload, rawBody, signature);
    } else if (eventType === 'refund.processed' || eventType === 'refund.failed') {
      outcome = await processRefundWebhookEvent(eventType, payload);
    }
  } catch (err) {
    outcome = { processingStatus: 'failed', resultText: err.message, relatedPaymentId: null };
  }

  await WebhookEvent.create({
    provider: 'razorpay',
    eventId,
    eventType,
    relatedPaymentId: outcome.relatedPaymentId,
    processingStatus: outcome.processingStatus,
    result: outcome.resultText,
  });

  res.json({ success: true, status: outcome.processingStatus });
});

export const getPaymentHistory = asyncHandler(async (req, res) => {
  const payments = await Payment.find({ userId: req.user._id })
    .populate('orderId')
    .sort({ createdAt: -1 })
    .lean();

  const paymentIds = payments.map((p) => p._id);
  const invoices = await Invoice.find({ paymentId: { $in: paymentIds } }).lean();
  const refunds = await Refund.find({ paymentId: { $in: paymentIds } }).lean();

  const invMap = new Map(invoices.map((i) => [i.paymentId.toString(), i]));
  const refMap = new Map(refunds.map((r) => [r.paymentId.toString(), r]));

  const items = payments.map((p) => ({
    ...p,
    invoice: invMap.get(p._id.toString()) || null,
    refund: refMap.get(p._id.toString()) || null,
  }));

  res.json({ success: true, data: { payments: items } });
});

export const getPaymentById = asyncHandler(async (req, res) => {
  const payment = await Payment.findOne({ _id: req.params.id, userId: req.user._id })
    .populate('orderId')
    .lean();
  if (!payment) {
    throw new AppError('Payment record not found', 404, 'PAYMENT_NOT_FOUND');
  }
  const invoice = await Invoice.findOne({ paymentId: payment._id }).lean();
  const refund = await Refund.findOne({ paymentId: payment._id }).lean();
  res.json({ success: true, data: { payment, invoice, refund } });
});

export const getCurrentSubscription = asyncHandler(async (req, res) => {
  const entitlements = await getUserEntitlements(req.user._id);
  const activeSub = entitlements.subscriptionId
    ? await Subscription.findById(entitlements.subscriptionId).populate('planId').lean()
    : null;
  res.json({
    success: true,
    data: {
      entitlements,
      subscription: activeSub,
      recurringBillingConfigured: getRazorpayPublicConfig().subscriptionsEnabled,
    },
  });
});

export const getSubscriptionHistory = asyncHandler(async (req, res) => {
  const subscriptions = await Subscription.find({ userId: req.user._id })
    .populate('planId')
    .sort({ createdAt: -1 })
    .lean();
  res.json({ success: true, data: { subscriptions } });
});

export const cancelSubscription = asyncHandler(async (req, res) => {
  const sub = await Subscription.findOne({
    userId: req.user._id,
    status: 'active',
  });
  if (!sub) {
    throw new AppError('No active paid subscription found to cancel', 404, 'NO_ACTIVE_SUBSCRIPTION');
  }
  sub.status = 'cancelled';
  sub.autoRenew = false;
  sub.cancelledAt = new Date();
  sub.cancellationReason = String(req.body.reason || 'User requested cancellation').slice(0, 500);
  await sub.save();

  await recordAuditLog({
    actor: req.user,
    action: 'subscription_cancelled',
    resource: 'Subscription',
    resourceId: sub._id,
    ipAddress: req.ip,
  });

  res.json({
    success: true,
    data: {
      subscription: sub,
      message: `Subscription cancelled. Access remains active until ${sub.currentPeriodEnd.toISOString().split('T')[0]}.`,
    },
  });
});

export const createRecurringSubscription = asyncHandler(async (_req, _res) => {
  if (!getRazorpayPublicConfig().subscriptionsEnabled) {
    throw new AppError(
      'Automated recurring Razorpay Subscriptions are not enabled in this environment. Use standard period plans via Checkout.',
      501,
      'RECURRING_NOT_CONFIGURED'
    );
  }
  throw new AppError('Razorpay Plan ID mapping required for recurring subscriptions.', 501);
});

export const requestRefund = asyncHandler(async (req, res) => {
  const { paymentId, reason, amountPaise } = req.body;
  const payment = await Payment.findOne({ _id: paymentId, userId: req.user._id });
  if (!payment) {
    throw new AppError('Payment record not found', 404, 'PAYMENT_NOT_FOUND');
  }
  if (!['captured', 'partially_refunded'].includes(payment.paymentStatus)) {
    throw new AppError('Only captured payments are eligible for a refund request', 400, 'NOT_ELIGIBLE');
  }

  // Policy: within 7 days of capture
  const ageDays = (Date.now() - new Date(payment.verifiedAt || payment.createdAt).getTime()) / 86400000;
  if (ageDays > 7) {
    throw new AppError(
      'Refund window (7 days from payment capture) has elapsed per our Refund Policy.',
      400,
      'REFUND_WINDOW_EXPIRED'
    );
  }

  const openRefund = await Refund.findOne({
    paymentId: payment._id,
    status: { $in: ['requested', 'under_review', 'approved'] },
  });
  if (openRefund) {
    throw new AppError('An active refund request already exists for this payment', 409, 'REFUND_EXISTS');
  }

  const remainingRefundable = payment.amountPaise - (payment.refundedAmountPaise || 0);
  if (remainingRefundable <= 0) {
    throw new AppError('This payment has already been fully refunded', 409, 'ALREADY_REFUNDED');
  }

  const requestedAmount = amountPaise !== undefined ? Number(amountPaise) : remainingRefundable;
  if (!Number.isInteger(requestedAmount) || requestedAmount <= 0 || requestedAmount > remainingRefundable) {
    throw new AppError(
      `Requested refund amount exceeds refundable balance (${remainingRefundable} paise).`,
      400,
      'INVALID_REFUND_AMOUNT'
    );
  }

  const isPartial = requestedAmount < payment.amountPaise;
  const refund = await Refund.create({
    userId: req.user._id,
    paymentId: payment._id,
    amountPaise: requestedAmount,
    refundType: isPartial ? 'partial' : 'full',
    gatewayStatus: 'not_initiated',
    isSimulated: Boolean(payment.isSimulated || (payment.razorpayPaymentId || '').startsWith('sim_')),
    reason,
    status: 'requested',
    statusHistory: [{ status: 'requested', note: 'Submitted by user for review' }],
  });

  await recordAuditLog({
    actor: req.user,
    action: 'refund_requested',
    resource: 'Refund',
    resourceId: refund._id,
    metadata: { amountPaise: requestedAmount, refundType: refund.refundType },
    ipAddress: req.ip,
  });

  res.status(201).json({ success: true, data: { refund } });
});

export const listRefunds = asyncHandler(async (req, res) => {
  const refunds = await Refund.find({ userId: req.user._id })
    .populate('paymentId')
    .sort({ createdAt: -1 })
    .lean();
  res.json({ success: true, data: { refunds } });
});

export const getRefundById = asyncHandler(async (req, res) => {
  let refund = await Refund.findOne({ _id: req.params.id, userId: req.user._id }).populate('paymentId');
  if (!refund) throw new AppError('Refund request not found', 404, 'NOT_FOUND');

  // Reconcile pending Razorpay refund if gateway configured
  const refundMode = refund.paymentId?.gatewayMode || null;
  if (refund.gatewayStatus === 'pending' && refund.razorpayRefundId && isRazorpayConfigured(refundMode)) {
    try {
      const razorpay = getRazorpayClient(refundMode);
      if (razorpay.refunds?.fetch) {
        const rzRef = await razorpay.refunds.fetch(refund.razorpayRefundId);
        if (rzRef?.status === 'processed') {
          const payment = await Payment.findById(refund.paymentId?._id || refund.paymentId);
          if (payment) {
            refund.gatewayStatus = 'processed';
            await applyConfirmedRefundEffects({
              refund,
              payment,
              note: `Confirmed via gateway status check (${refund.razorpayRefundId})`,
            });
          }
        } else if (rzRef?.status === 'failed') {
          refund.gatewayStatus = 'failed';
          refund.status = 'failed';
          refund.statusHistory.push({ status: 'failed', note: 'Gateway reported refund failed' });
          await refund.save();
        }
      }
    } catch {
      // Leave pending if gateway unreachable
    }
  }

  res.json({ success: true, data: { refund: refund.toObject() } });
});

export const listInvoices = asyncHandler(async (req, res) => {
  const invoices = await Invoice.find({ userId: req.user._id }).sort({ createdAt: -1 }).lean();
  res.json({ success: true, data: { invoices } });
});

export const getInvoiceById = asyncHandler(async (req, res) => {
  const invoice = await Invoice.findOne({ _id: req.params.id, userId: req.user._id })
    .populate('paymentId')
    .lean();
  if (!invoice) throw new AppError('Invoice/Receipt not found', 404, 'NOT_FOUND');
  res.json({ success: true, data: { invoice } });
});

export const downloadInvoicePdf = asyncHandler(async (req, res) => {
  const query =
    req.user.role === 'admin'
      ? { _id: req.params.id }
      : { _id: req.params.id, userId: req.user._id };
  const invoice = await Invoice.findOne(query).lean();
  if (!invoice) throw new AppError('Invoice/Receipt not found', 404, 'NOT_FOUND');
  streamInvoicePdf(invoice, res);
});
