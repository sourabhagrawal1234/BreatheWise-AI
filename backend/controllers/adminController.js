import bcrypt from 'bcryptjs';
import { buildSafeRegExp } from '../utils/regex.js';
import { User } from '../models/User.js';
import { UserProfile } from '../models/UserProfile.js';
import { Subscription } from '../models/Subscription.js';
import { Plan } from '../models/Plan.js';
import { Order } from '../models/Order.js';
import { Payment } from '../models/Payment.js';
import { Refund } from '../models/Refund.js';
import { Invoice } from '../models/Invoice.js';
import { Coupon } from '../models/Coupon.js';
import { Feedback } from '../models/Feedback.js';
import { Advisory } from '../models/Advisory.js';
import { MonitoringStation } from '../models/MonitoringStation.js';
import { AirQualityMeasurement } from '../models/AirQualityMeasurement.js';
import { AuditLog } from '../models/AuditLog.js';
import { SystemSetting } from '../models/SystemSetting.js';
import { SupportTicket } from '../models/SupportTicket.js';
import { getCpcbProviderStatus } from '../services/airQuality/cpcbAdapter.js';
import { getOpenAqProviderStatus } from '../services/airQuality/openaqAdapter.js';
import {
  getRazorpayClient,
  getRazorpayPublicConfig,
  isRazorpayConfigured,
  recordRazorpayGatewayResult,
} from '../services/payment/razorpayService.js';
import { applyConfirmedRefundEffects } from '../services/payment/paymentFulfillmentService.js';
import { getDatabaseStatus } from '../config/db.js';
import { env } from '../config/env.js';
import {
  DEFAULT_STAFF_PERMISSIONS,
  VALID_STAFF_PERMISSIONS,
  sanitizeStaffPermissions,
} from '../config/permissions.js';
import { asyncHandler, AppError } from '../utils/asyncHandler.js';
import { recordAuditLog } from '../utils/auditLogger.js';

export const getAdminDashboard = asyncHandler(async (_req, res) => {
  const [
    totalUsers,
    activeUsers,
    staffCount,
    premiumMemberships,
    feedbackCount,
    recentTransactions,
    recentRefunds,
    stationCount,
    measurementCount,
  ] = await Promise.all([
    User.countDocuments({ role: 'user' }),
    User.countDocuments({ role: 'user', status: 'active' }),
    User.countDocuments({ role: 'staff' }),
    Subscription.countDocuments({ status: 'active', currentPeriodEnd: { $gt: new Date() } }),
    Feedback.countDocuments(),
    Payment.find().populate('userId', 'name email').sort({ createdAt: -1 }).limit(6).lean(),
    Refund.find().populate('userId', 'name email').sort({ createdAt: -1 }).limit(6).lean(),
    MonitoringStation.countDocuments(),
    AirQualityMeasurement.countDocuments(),
  ]);

  const cpcb = getCpcbProviderStatus();
  const openaq = getOpenAqProviderStatus();

  res.json({
    success: true,
    data: {
      stats: {
        totalUsers,
        activeUsers,
        staffCount,
        premiumMemberships,
        availableProviders: [cpcb.configured, openaq.configured, true].filter(Boolean).length,
        failedApiRequests: (cpcb.failedRequests || 0) + (openaq.failedRequests || 0),
        feedbackCount,
        stationCount,
        measurementCount,
      },
      health: {
        database: getDatabaseStatus(),
        cpcb,
        openaq,
        razorpayConfigured: isRazorpayConfigured(),
        razorpay: getRazorpayPublicConfig(),
      },
      recentTransactions,
      recentRefunds,
    },
  });
});

export const listUsers = asyncHandler(async (req, res) => {
  const { search = '', role = '', status = '' } = req.query;
  const query = {};
  if (role) query.role = role;
  if (status) query.status = status;
  if (search) {
    const rx = buildSafeRegExp(search);
    query.$or = [{ name: rx }, { email: rx }];
  }

  const users = await User.find(query)
    .select('-activeSessions')
    .sort({ createdAt: -1 })
    .limit(100)
    .lean();

  res.json({ success: true, data: { users } });
});

export const getUserDetails = asyncHandler(async (req, res) => {
  const user = await User.findById(req.params.id).select('-activeSessions').lean();
  if (!user) throw new AppError('User not found', 404, 'USER_NOT_FOUND');

  const [profile, subscriptions, tickets, recentAudit] = await Promise.all([
    UserProfile.findOne({ userId: user._id }).lean(),
    Subscription.find({ userId: user._id }).populate('planId').sort({ createdAt: -1 }).lean(),
    SupportTicket.find({ userId: user._id }).sort({ createdAt: -1 }).lean(),
    AuditLog.find({ actorId: user._id }).sort({ createdAt: -1 }).limit(15).lean(),
  ]);

  res.json({
    success: true,
    data: { user, profile, subscriptions, tickets, recentAudit },
  });
});

export const updateUserByAdmin = asyncHandler(async (req, res) => {
  const target = await User.findById(req.params.id);
  if (!target) throw new AppError('User not found', 404, 'USER_NOT_FOUND');

  // Protect admin from locking themselves out
  if (target._id.toString() === req.user._id.toString() && req.body.status === 'disabled') {
    throw new AppError('Administrators cannot disable their own active account', 400, 'SELF_DISABLE_BLOCKED');
  }

  if (req.body.status && ['active', 'disabled'].includes(req.body.status)) {
    target.status = req.body.status;
  }
  if (req.body.permissions && Array.isArray(req.body.permissions)) {
    if (target.role !== 'staff') {
      throw new AppError(
        'Permissions can only be assigned to staff accounts',
        400,
        'INVALID_ROLE_PERMISSIONS'
      );
    }
    const invalid = req.body.permissions.filter((p) => !VALID_STAFF_PERMISSIONS.includes(p));
    if (invalid.length > 0) {
      throw new AppError(
        `Unsupported staff permissions requested: ${invalid.join(', ')}`,
        400,
        'INVALID_PERMISSIONS'
      );
    }
    target.permissions = sanitizeStaffPermissions(req.body.permissions);
  }
  await target.save();

  await recordAuditLog({
    actor: req.user,
    action: 'admin_user_updated',
    resource: 'User',
    resourceId: target._id,
    metadata: { status: target.status },
    ipAddress: req.ip,
  });

  res.json({
    success: true,
    data: {
      user: {
        id: target._id,
        name: target.name,
        email: target.email,
        role: target.role,
        status: target.status,
        permissions: target.permissions,
      },
    },
  });
});

export const listStaff = asyncHandler(async (_req, res) => {
  const staff = await User.find({ role: 'staff' }).select('-activeSessions').sort({ createdAt: -1 }).lean();
  res.json({ success: true, data: { staff } });
});

export const createStaff = asyncHandler(async (req, res) => {
  const { name, email, password, permissions } = req.body;
  const existing = await User.findOne({ email }).lean();
  if (existing) {
    throw new AppError('An account with this email already exists', 409, 'EMAIL_EXISTS');
  }

  const sanitizedPermissions =
    Array.isArray(permissions) && permissions.length > 0
      ? sanitizeStaffPermissions(permissions)
      : [...DEFAULT_STAFF_PERMISSIONS];

  const passwordHash = await bcrypt.hash(password, 12);
  const staff = await User.create({
    name,
    email,
    passwordHash,
    role: 'staff',
    permissions: sanitizedPermissions,
    status: 'active',
    emailVerified: true,
    acceptedTermsAt: new Date(),
  });

  await UserProfile.create({ userId: staff._id });

  await recordAuditLog({
    actor: req.user,
    action: 'admin_staff_created',
    resource: 'User',
    resourceId: staff._id,
    metadata: { email: staff.email, permissions: staff.permissions },
    ipAddress: req.ip,
  });

  res.status(201).json({
    success: true,
    data: {
      staff: {
        id: staff._id,
        name: staff.name,
        email: staff.email,
        role: staff.role,
        permissions: staff.permissions,
        status: staff.status,
      },
    },
  });
});

export const updateStaff = asyncHandler(async (req, res) => {
  const staff = await User.findOne({ _id: req.params.id, role: 'staff' });
  if (!staff) throw new AppError('Staff account not found', 404, 'STAFF_NOT_FOUND');

  if (req.body.status && ['active', 'disabled'].includes(req.body.status)) {
    staff.status = req.body.status;
  }
  if (Array.isArray(req.body.permissions)) {
    const invalid = req.body.permissions.filter((p) => !VALID_STAFF_PERMISSIONS.includes(p));
    if (invalid.length > 0) {
      throw new AppError(
        `Unsupported staff permissions requested: ${invalid.join(', ')}`,
        400,
        'INVALID_PERMISSIONS'
      );
    }
    staff.permissions = sanitizeStaffPermissions(req.body.permissions);
  }
  await staff.save();

  await recordAuditLog({
    actor: req.user,
    action: 'admin_staff_updated',
    resource: 'User',
    resourceId: staff._id,
    metadata: { status: staff.status, permissions: staff.permissions },
    ipAddress: req.ip,
  });

  res.json({ success: true, data: { staff } });
});

export const listAllPlansAdmin = asyncHandler(async (_req, res) => {
  const plans = await Plan.find().sort({ amountPaise: 1 }).lean();
  res.json({ success: true, data: { plans } });
});

export const upsertPlanAdmin = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const payload = {
    name: req.body.name,
    slug: req.body.slug,
    tier: req.body.tier,
    description: req.body.description,
    amountPaise: Number(req.body.amountPaise),
    interval: req.body.interval,
    billingType: req.body.billingType || 'one_time_period',
    durationDays: Number(req.body.durationDays) || 30,
    features: req.body.features || [],
    limits: req.body.limits || {},
    isActive: req.body.isActive !== undefined ? Boolean(req.body.isActive) : true,
  };

  let plan;
  if (id) {
    plan = await Plan.findByIdAndUpdate(id, { $set: payload }, { new: true, runValidators: true });
    if (!plan) throw new AppError('Plan not found', 404, 'PLAN_NOT_FOUND');
  } else {
    plan = await Plan.create(payload);
  }

  await recordAuditLog({
    actor: req.user,
    action: id ? 'admin_plan_updated' : 'admin_plan_created',
    resource: 'Plan',
    resourceId: plan._id,
    metadata: { slug: plan.slug, amountPaise: plan.amountPaise },
    ipAddress: req.ip,
  });

  res.json({ success: true, data: { plan } });
});

export const listAdminPayments = asyncHandler(async (_req, res) => {
  const payments = await Payment.find()
    .populate('userId', 'name email')
    .populate('orderId')
    .sort({ createdAt: -1 })
    .limit(150)
    .lean();
  res.json({ success: true, data: { payments } });
});

export const listAdminSubscriptions = asyncHandler(async (_req, res) => {
  const subscriptions = await Subscription.find()
    .populate('userId', 'name email')
    .populate('planId', 'name slug tier amountPaise')
    .sort({ createdAt: -1 })
    .limit(150)
    .lean();
  res.json({ success: true, data: { subscriptions } });
});

export const listAdminInvoices = asyncHandler(async (_req, res) => {
  const invoices = await Invoice.find()
    .populate('userId', 'name email')
    .sort({ createdAt: -1 })
    .limit(150)
    .lean();
  res.json({ success: true, data: { invoices } });
});

export const listAdminRefunds = asyncHandler(async (_req, res) => {
  const refunds = await Refund.find()
    .populate('userId', 'name email')
    .populate('paymentId')
    .sort({ createdAt: -1 })
    .limit(150)
    .lean();
  res.json({ success: true, data: { refunds } });
});

/**
 * Handle refund approval for sandbox/simulated test payments outside production.
 */
async function processSimulatedAdminRefund({ req, refund, payment, adminNotes, allowSimulatedRefund }) {
  if (env.nodeEnv === 'production') {
    throw new AppError(
      'Simulated refunds cannot be processed in a production environment.',
      400,
      'SIMULATED_REFUND_BLOCKED_IN_PROD'
    );
  }
  if (!allowSimulatedRefund) {
    throw new AppError(
      'This payment was created in simulated sandbox mode. Set allowSimulatedRefund: true to mark it as a clearly labelled simulated refund.',
      400,
      'SIMULATED_CONFIRMATION_REQUIRED'
    );
  }

  refund.isSimulated = true;
  refund.gatewayStatus = 'simulated';
  refund.adminNotes = adminNotes;
  refund.processedBy = req.user._id;
  const result = await applyConfirmedRefundEffects({
    refund,
    payment,
    note: 'Simulated/test refund processed in non-production sandbox (no real money moved)',
  });

  await recordAuditLog({
    actor: req.user,
    action: 'admin_refund_simulated',
    resource: 'Refund',
    resourceId: refund._id,
    metadata: { amountPaise: refund.amountPaise, isFullRefund: result.isFullRefund },
    ipAddress: req.ip,
  });

  return { success: true, simulated: true, data: { refund: result.refund } };
}

/**
 * Call Razorpay refunds API and map gateway errors to operational audit logs and HTTP errors.
 */
async function initiateGatewayRefund({ req, refund, payment, paymentMode, adminNotes }) {
  try {
    const razorpay = getRazorpayClient(paymentMode);
    const rzRefund = await razorpay.payments.refund(payment.razorpayPaymentId, {
      amount: refund.amountPaise,
      notes: { refundRequestId: refund._id.toString() },
    });
    recordRazorpayGatewayResult({ success: true, mode: paymentMode });
    return rzRefund;
  } catch (err) {
    recordRazorpayGatewayResult({
      success: false,
      mode: paymentMode,
      error: err?.error?.description || err.message,
    });
    refund.gatewayStatus = 'failed';
    refund.status = 'failed';
    refund.adminNotes = adminNotes;
    refund.processedBy = req.user._id;
    refund.statusHistory.push({
      status: 'failed',
      note: `Gateway refund request failed: ${err?.error?.description || err.message}`,
    });
    await refund.save();

    await recordAuditLog({
      actor: req.user,
      action: 'admin_refund_gateway_failed',
      resource: 'Refund',
      resourceId: refund._id,
      result: 'failure',
      metadata: { error: err.message },
      ipAddress: req.ip,
    });

    throw new AppError(
      err?.error?.description || err.message || 'Razorpay refund API call failed.',
      502,
      'GATEWAY_REFUND_FAILED'
    );
  }
}

/**
 * Apply gateway refund outcome (failed, pending reconciliation, or immediately processed).
 */
async function handleGatewayRefundOutcome({ req, res, refund, payment, rzRefund }) {
  if (rzRefund.status === 'failed') {
    refund.gatewayStatus = 'failed';
    refund.status = 'failed';
    refund.statusHistory.push({
      status: 'failed',
      note: `Razorpay returned failed refund status (${rzRefund.id})`,
    });
    await refund.save();

    await recordAuditLog({
      actor: req.user,
      action: 'admin_refund_failed',
      resource: 'Refund',
      resourceId: refund._id,
      result: 'failure',
      metadata: { razorpayRefundId: rzRefund.id },
      ipAddress: req.ip,
    });

    return res.status(502).json({
      success: false,
      error: { code: 'GATEWAY_REFUND_FAILED', message: 'Razorpay reported the refund as failed.' },
      data: { refund },
    });
  }

  if (rzRefund.status !== 'processed') {
    refund.gatewayStatus = 'pending';
    refund.status = 'approved';
    refund.statusHistory.push({
      status: 'approved',
      note: `Gateway refund initiated (${rzRefund.id}, status: ${rzRefund.status || 'pending'}). Awaiting webhook/reconciliation confirmation.`,
    });
    await refund.save();

    await recordAuditLog({
      actor: req.user,
      action: 'admin_refund_initiated_pending',
      resource: 'Refund',
      resourceId: refund._id,
      metadata: { razorpayRefundId: rzRefund.id, gatewayStatus: rzRefund.status || 'pending' },
      ipAddress: req.ip,
    });

    return res.status(202).json({
      success: true,
      pending: true,
      data: {
        refund,
        message: 'Refund initiated with Razorpay and awaiting gateway completion confirmation.',
      },
    });
  }

  refund.gatewayStatus = 'processed';
  const finalized = await applyConfirmedRefundEffects({
    refund,
    payment,
    note: `Gateway refund processed (${rzRefund.id})`,
  });

  await recordAuditLog({
    actor: req.user,
    action: 'admin_refund_processed',
    resource: 'Refund',
    resourceId: refund._id,
    metadata: {
      razorpayRefundId: refund.razorpayRefundId,
      amountPaise: refund.amountPaise,
      isFullRefund: finalized.isFullRefund,
    },
    ipAddress: req.ip,
  });

  return res.json({ success: true, data: { refund: finalized.refund } });
}

export const processRefundByAdmin = asyncHandler(async (req, res) => {
  const {
    action,
    adminNotes = '',
    confirmGatewayRefund = false,
    allowSimulatedRefund = false,
  } = req.body;
  const refund = await Refund.findById(req.params.id).populate('paymentId');
  if (!refund) throw new AppError('Refund request not found', 404, 'REFUND_NOT_FOUND');

  if (['processed', 'rejected'].includes(refund.status)) {
    throw new AppError(`Refund request is already finalized (${refund.status})`, 409, 'REFUND_ALREADY_FINALIZED');
  }

  if (action === 'reject') {
    refund.status = 'rejected';
    refund.adminNotes = adminNotes;
    refund.processedBy = req.user._id;
    refund.statusHistory.push({ status: 'rejected', note: adminNotes || 'Rejected by admin' });
    await refund.save();

    await recordAuditLog({
      actor: req.user,
      action: 'admin_refund_rejected',
      resource: 'Refund',
      resourceId: refund._id,
      ipAddress: req.ip,
    });
    return res.json({ success: true, data: { refund } });
  }

  if (action !== 'approve_and_refund') {
    throw new AppError('Unsupported refund action. Use reject or approve_and_refund.', 400, 'INVALID_ACTION');
  }

  if (!confirmGatewayRefund) {
    throw new AppError(
      'Explicit confirmation (confirmGatewayRefund: true) is required before initiating a refund.',
      400,
      'CONFIRMATION_REQUIRED'
    );
  }

  const payment = await Payment.findById(refund.paymentId?._id || refund.paymentId);
  if (!payment || !['captured', 'partially_refunded'].includes(payment.paymentStatus)) {
    throw new AppError('Underlying payment is not in captured or partially refunded state', 400, 'INVALID_PAYMENT_STATE');
  }

  const remainingRefundable = payment.amountPaise - (payment.refundedAmountPaise || 0);
  if (refund.amountPaise > remainingRefundable || remainingRefundable <= 0) {
    throw new AppError(
      `Requested refund (${refund.amountPaise} paise) exceeds refundable remaining balance (${remainingRefundable} paise).`,
      400,
      'INVALID_REFUND_AMOUNT'
    );
  }

  const isSimulatedPayment = Boolean(
    payment.isSimulated ||
      refund.isSimulated ||
      (payment.razorpayPaymentId && payment.razorpayPaymentId.startsWith('sim_'))
  );
  if (isSimulatedPayment) {
    const payload = await processSimulatedAdminRefund({
      req,
      refund,
      payment,
      adminNotes,
      allowSimulatedRefund,
    });
    return res.json(payload);
  }

  const paymentMode = payment.gatewayMode || null;
  if (!isRazorpayConfigured(paymentMode) || !payment.razorpayPaymentId) {
    refund.statusHistory.push({
      status: refund.status,
      note: 'Gateway refund blocked: Razorpay credentials or payment reference unavailable.',
    });
    await refund.save();

    await recordAuditLog({
      actor: req.user,
      action: 'admin_refund_blocked_no_gateway',
      resource: 'Refund',
      resourceId: refund._id,
      result: 'denied',
      ipAddress: req.ip,
    });

    throw new AppError(
      'Razorpay gateway is not configured on this server. Real refunds cannot be marked processed without gateway confirmation.',
      503,
      'RAZORPAY_NOT_CONFIGURED'
    );
  }

  const rzRefund = await initiateGatewayRefund({ req, refund, payment, paymentMode, adminNotes });
  refund.razorpayRefundId = rzRefund.id;
  refund.adminNotes = adminNotes;
  refund.processedBy = req.user._id;
  return handleGatewayRefundOutcome({ req, res, refund, payment, rzRefund });
});

export const reconcileRefundByAdmin = asyncHandler(async (req, res) => {
  const refund = await Refund.findById(req.params.id).populate('paymentId');
  if (!refund) throw new AppError('Refund request not found', 404, 'REFUND_NOT_FOUND');

  if (!refund.razorpayRefundId) {
    throw new AppError('No Razorpay refund ID is attached to this refund request', 400, 'NO_GATEWAY_REFUND_ID');
  }

  const razorpay = getRazorpayClient(refund.paymentId?.gatewayMode || null);
  const rzRefund = await razorpay.refunds.fetch(refund.razorpayRefundId);
  recordRazorpayGatewayResult({ success: true, mode: refund.paymentId?.gatewayMode || null });

  if (rzRefund.status === 'processed') {
    const payment = await Payment.findById(refund.paymentId?._id || refund.paymentId);
    if (payment) {
      refund.gatewayStatus = 'processed';
      await applyConfirmedRefundEffects({
        refund,
        payment,
        note: `Reconciled processed refund with Razorpay (${refund.razorpayRefundId})`,
      });
    }
  } else if (rzRefund.status === 'failed') {
    refund.gatewayStatus = 'failed';
    refund.status = 'failed';
    refund.statusHistory.push({
      status: 'failed',
      note: `Reconciliation reported failed status (${refund.razorpayRefundId})`,
    });
    await refund.save();
  }

  await recordAuditLog({
    actor: req.user,
    action: 'admin_refund_reconciled',
    resource: 'Refund',
    resourceId: refund._id,
    metadata: { razorpayRefundId: refund.razorpayRefundId, status: refund.status },
    ipAddress: req.ip,
  });

  res.json({ success: true, data: { refund } });
});

export const listCouponsAdmin = asyncHandler(async (_req, res) => {
  const coupons = await Coupon.find().sort({ createdAt: -1 }).lean();
  res.json({ success: true, data: { coupons } });
});

export const createCouponAdmin = asyncHandler(async (req, res) => {
  const coupon = await Coupon.create({
    code: String(req.body.code).toUpperCase().trim(),
    discountType: req.body.discountType,
    discountValue: Number(req.body.discountValue),
    validUntil: req.body.validUntil ? new Date(req.body.validUntil) : null,
    usageLimit: Number(req.body.usageLimit) || 100,
    isActive: req.body.isActive !== undefined ? Boolean(req.body.isActive) : true,
  });
  await recordAuditLog({
    actor: req.user,
    action: 'admin_coupon_created',
    resource: 'Coupon',
    resourceId: coupon._id,
    ipAddress: req.ip,
  });
  res.status(201).json({ success: true, data: { coupon } });
});

export const listAdminStations = asyncHandler(async (_req, res) => {
  const stations = await MonitoringStation.find().sort({ city: 1, name: 1 }).limit(200).lean();
  res.json({ success: true, data: { stations } });
});

export const updateAdminStation = asyncHandler(async (req, res) => {
  // Only allow application-level metadata updates; never alter raw source readings
  const station = await MonitoringStation.findByIdAndUpdate(
    req.params.id,
    {
      $set: {
        ...(req.body.isVisible !== undefined ? { isVisible: Boolean(req.body.isVisible) } : {}),
        ...(req.body.adminNotes !== undefined ? { adminNotes: String(req.body.adminNotes) } : {}),
      },
    },
    { new: true }
  );
  if (!station) throw new AppError('Station not found', 404, 'NOT_FOUND');
  await recordAuditLog({
    actor: req.user,
    action: 'admin_station_metadata_updated',
    resource: 'MonitoringStation',
    resourceId: station._id,
    ipAddress: req.ip,
  });
  res.json({ success: true, data: { station } });
});

export const listAuditLogs = asyncHandler(async (req, res) => {
  const logs = await AuditLog.find()
    .sort({ createdAt: -1 })
    .limit(Math.min(Number(req.query.limit) || 100, 300))
    .lean();
  res.json({ success: true, data: { logs } });
});

export const getAdminReports = asyncHandler(async (_req, res) => {
  const [
    userCount,
    staffCount,
    activeSubscriptions,
    paidOrdersAgg,
    refundsAgg,
    stationCount,
    measurementCount,
    feedbackCount,
  ] = await Promise.all([
    User.countDocuments({ role: 'user' }),
    User.countDocuments({ role: 'staff' }),
    Subscription.countDocuments({ status: 'active' }),
    Order.aggregate([
      { $match: { status: 'paid' } },
      { $group: { _id: null, totalPaise: { $sum: '$amountPaise' }, count: { $sum: 1 } } },
    ]),
    Refund.aggregate([
      { $match: { status: 'processed' } },
      { $group: { _id: null, totalPaise: { $sum: '$amountPaise' }, count: { $sum: 1 } } },
    ]),
    MonitoringStation.countDocuments(),
    AirQualityMeasurement.countDocuments(),
    Feedback.countDocuments(),
  ]);

  res.json({
    success: true,
    data: {
      summary: {
        userCount,
        staffCount,
        activeSubscriptions,
        paidTransactionsCount: paidOrdersAgg[0]?.count || 0,
        totalRevenuePaise: paidOrdersAgg[0]?.totalPaise || 0,
        processedRefundsCount: refundsAgg[0]?.count || 0,
        totalRefundedPaise: refundsAgg[0]?.totalPaise || 0,
        stationCount,
        measurementCount,
        feedbackCount,
      },
      providers: {
        cpcb: getCpcbProviderStatus(),
        openaq: getOpenAqProviderStatus(),
      },
    },
  });
});

export const getAdminSettings = asyncHandler(async (_req, res) => {
  let settings = await SystemSetting.findOne({ key: 'global' }).lean();
  if (!settings) {
    settings = await SystemSetting.create({ key: 'global' });
  }
  res.json({ success: true, data: { settings } });
});

export const updateAdminSettings = asyncHandler(async (req, res) => {
  const allowed = {};
  const fields = [
    'appTitle',
    'tagline',
    'maintenanceMode',
    'maintenanceMessage',
    'freshnessThresholds',
    'aiModelConfig',
    'publicFeatures',
    'supportedLanguages',
  ];
  for (const key of fields) {
    if (req.body[key] !== undefined) allowed[key] = req.body[key];
  }

  const settings = await SystemSetting.findOneAndUpdate(
    { key: 'global' },
    { $set: allowed },
    { new: true, upsert: true }
  );

  await recordAuditLog({
    actor: req.user,
    action: 'admin_settings_updated',
    resource: 'SystemSetting',
    resourceId: settings._id,
    metadata: { maintenanceMode: settings.maintenanceMode },
    ipAddress: req.ip,
  });

  res.json({ success: true, data: { settings } });
});

export const reviewAdvisoryByAdmin = asyncHandler(async (req, res) => {
  const advisory = await Advisory.findById(req.params.id);
  if (!advisory) throw new AppError('Advisory not found', 404, 'NOT_FOUND');

  advisory.reviewStatus = req.body.reviewStatus;
  advisory.reviewNotes = req.body.reviewNotes || '';
  advisory.reviewedBy = req.user._id;
  await advisory.save();

  await recordAuditLog({
    actor: req.user,
    action: 'admin_advisory_reviewed',
    resource: 'Advisory',
    resourceId: advisory._id,
    metadata: { reviewStatus: advisory.reviewStatus },
    ipAddress: req.ip,
  });

  res.json({ success: true, data: { advisory } });
});
