import { Order } from '../../models/Order.js';
import { Payment } from '../../models/Payment.js';
import { Subscription } from '../../models/Subscription.js';
import { Invoice } from '../../models/Invoice.js';
import { Plan } from '../../models/Plan.js';
import { Coupon } from '../../models/Coupon.js';
import { Notification } from '../../models/Notification.js';
import { env, resolveRazorpayCredentials } from '../../config/env.js';

function generateInvoiceNumber() {
  const year = new Date().getFullYear();
  const rand = Math.floor(100000 + Math.random() * 900000);
  return `BW-${year}-${rand}`;
}

export async function recordAuthorizedPayment({
  order,
  razorpayPaymentId,
  razorpayOrderId,
  paymentMethodType = 'razorpay',
}) {
  if (order && order.status === 'created') {
    order.status = 'pending_verification';
    await order.save();
  }

  let payment = razorpayPaymentId ? await Payment.findOne({ razorpayPaymentId }) : null;
  const resolvedMode = order?.gatewayMode || resolveRazorpayCredentials().mode;
  if (!payment) {
    payment = await Payment.create({
      userId: order.userId,
      orderId: order._id,
      ...(razorpayPaymentId ? { razorpayPaymentId } : {}),
      razorpayOrderId: razorpayOrderId || order.razorpayOrderId,
      amountPaise: order.amountPaise,
      currency: order.currency,
      gatewayMode: resolvedMode,
      paymentMethodType,
      paymentStatus: 'authorized',
    });
  } else if (payment.paymentStatus === 'created') {
    payment.paymentStatus = 'authorized';
    payment.paymentMethodType = paymentMethodType || payment.paymentMethodType;
    payment.gatewayMode = payment.gatewayMode || resolvedMode;
    await payment.save();
  }
  return payment;
}

/**
 * Idempotent fulfillment of a verified Razorpay captured payment.
 * Safe to invoke from both /api/payments/verify and /api/webhooks/razorpay.
 */
export async function fulfillCapturedPayment({
  order,
  user,
  razorpayPaymentId,
  razorpayOrderId,
  paymentMethodType = 'razorpay',
}) {
  let payment = await Payment.findOne({ razorpayPaymentId });
  const resolvedMode = order?.gatewayMode || resolveRazorpayCredentials().mode;
  if (!payment) {
    payment = await Payment.create({
      userId: order.userId,
      orderId: order._id,
      razorpayPaymentId,
      razorpayOrderId: razorpayOrderId || order.razorpayOrderId,
      amountPaise: order.amountPaise,
      currency: order.currency,
      gatewayMode: resolvedMode,
      paymentMethodType,
      paymentStatus: 'captured',
      verifiedAt: new Date(),
    });
  } else if (payment.paymentStatus !== 'captured' && payment.paymentStatus !== 'refunded') {
    payment.paymentStatus = 'captured';
    payment.paymentMethodType = paymentMethodType || payment.paymentMethodType;
    payment.gatewayMode = payment.gatewayMode || resolvedMode;
    payment.verifiedAt = new Date();
    await payment.save();
  }

  if (order.status !== 'paid') {
    order.status = 'paid';
    await order.save();

    if (order.couponCode) {
      await Coupon.updateOne({ code: order.couponCode }, { $inc: { usedCount: 1 } });
    }
  }

  let subscription = await Subscription.findOne({ sourceOrderId: order._id });
  if (!subscription) {
    const plan = await Plan.findById(order.planId);
    const durationDays = plan?.durationDays || order.planSnapshot?.durationDays || 30;
    const now = new Date();
    const periodEnd = new Date(now.getTime() + durationDays * 86400000);

    await Subscription.updateMany(
      { userId: order.userId, status: 'active' },
      { $set: { status: 'expired' } }
    );

    subscription = await Subscription.create({
      userId: order.userId,
      planId: order.planId,
      sourceOrderId: order._id,
      status: 'active',
      billingInterval: plan?.interval || order.planSnapshot?.interval || 'monthly',
      autoRenew: false,
      currentPeriodStart: now,
      currentPeriodEnd: periodEnd,
    });
  }

  let invoice = await Invoice.findOne({ paymentId: payment._id });
  if (!invoice) {
    const hasGstin = Boolean(env.merchantGstin);
    invoice = await Invoice.create({
      userId: order.userId,
      paymentId: payment._id,
      invoiceNumber: generateInvoiceNumber(),
      documentType: hasGstin ? 'tax_invoice' : 'payment_receipt',
      billingDetails: {
        customerName: user?.name || 'BreatheWise Member',
        customerEmail: user?.email || '',
        merchantName: env.merchantLegalName,
        merchantAddress: env.merchantAddress || '',
        merchantGstin: hasGstin ? env.merchantGstin : '',
        planName: order.planSnapshot?.name || 'BreatheWise Membership',
        planInterval: order.planSnapshot?.interval || 'monthly',
      },
      taxDetails: {
        baseAmountPaise: order.planSnapshot?.baseAmountPaise ?? order.amountPaise,
        discountPaise: order.discountPaise || 0,
        taxRatePercent: hasGstin ? env.taxRatePercent : 0,
        taxAmountPaise: order.taxPaise || 0,
        note: hasGstin
          ? 'Tax invoice issued with configured merchant GSTIN.'
          : 'Payment receipt issued (GST registration details not configured).',
      },
      amountPaise: order.amountPaise,
      currency: order.currency,
      invoiceStatus: 'issued',
    });

    await Notification.create({
      userId: order.userId,
      audience: 'user',
      category: 'payment',
      title: `${order.planSnapshot?.name || 'BreatheWise Plus'} Activated`,
      message: `Your payment (${razorpayPaymentId}) was verified and your membership is active.`,
      link: `/dashboard/invoices/${invoice._id}`,
    });
  }

  return { payment, subscription, invoice, order };
}

/**
 * Idempotently finalize a confirmed (or explicitly simulated in non-prod) refund.
 * Full refunds cancel active entitlement; partial refunds adjust balance without dropping subscription.
 */
export async function applyConfirmedRefundEffects({ refund, payment, note }) {
  if (refund.status === 'processed') {
    return { refund, payment, isFullRefund: payment.paymentStatus === 'refunded' };
  }

  const nextRefundedTotal = Math.min(
    payment.amountPaise,
    (payment.refundedAmountPaise || 0) + refund.amountPaise
  );
  const isFullRefund = nextRefundedTotal >= payment.amountPaise;

  refund.refundType = isFullRefund ? 'full' : 'partial';
  refund.status = 'processed';
  refund.statusHistory.push({
    status: 'processed',
    note: note || `Refund confirmed (${refund.amountPaise} paise)`,
  });
  await refund.save();

  payment.refundedAmountPaise = nextRefundedTotal;
  payment.paymentStatus = isFullRefund ? 'refunded' : 'partially_refunded';
  await payment.save();

  await Invoice.updateOne(
    { paymentId: payment._id },
    { $set: { invoiceStatus: isFullRefund ? 'refunded' : 'partially_refunded' } }
  );

  if (isFullRefund) {
    await Subscription.updateMany(
      { sourceOrderId: payment.orderId, status: 'active' },
      {
        $set: {
          status: 'cancelled',
          cancelledAt: new Date(),
          cancellationReason: 'Full refund processed',
        },
      }
    );
  }

  return { refund, payment, isFullRefund };
}

export async function recordFailedPayment({
  order,
  razorpayPaymentId = '',
  razorpayOrderId = '',
  reason = 'Payment failed',
}) {
  if (order && order.status === 'created') {
    order.status = 'failed';
    await order.save();
  }
  const existing = razorpayPaymentId ? await Payment.findOne({ razorpayPaymentId }) : null;
  if (existing && existing.paymentStatus !== 'captured' && existing.paymentStatus !== 'refunded') {
    existing.paymentStatus = 'failed';
    existing.failureReason = reason;
    await existing.save();
    return existing;
  }
  if (existing) return existing;

  return Payment.create({
    userId: order.userId,
    orderId: order._id,
    ...(razorpayPaymentId ? { razorpayPaymentId } : {}),
    razorpayOrderId: razorpayOrderId || order.razorpayOrderId || order.internalOrderId,
    amountPaise: order.amountPaise,
    currency: order.currency,
    gatewayMode: order?.gatewayMode || resolveRazorpayCredentials().mode,
    paymentStatus: 'failed',
    failureReason: reason,
  });
}
