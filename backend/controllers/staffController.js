import { Advisory } from '../models/Advisory.js';
import { Feedback } from '../models/Feedback.js';
import { Notification } from '../models/Notification.js';
import { ContentPage } from '../models/ContentPage.js';
import { AuditLog } from '../models/AuditLog.js';
import { getCpcbProviderStatus } from '../services/airQuality/cpcbAdapter.js';
import { getOpenAqProviderStatus } from '../services/airQuality/openaqAdapter.js';
import { asyncHandler, AppError } from '../utils/asyncHandler.js';
import { recordAuditLog } from '../utils/auditLogger.js';
import { hasPermission } from '../middleware/auth.js';
import { STAFF_PERMISSIONS } from '../config/permissions.js';

export const getStaffDashboard = asyncHandler(async (req, res) => {
  const [
    openFeedbackCount,
    openStationIssuesCount,
    pendingAdvisoriesCount,
    recentFeedback,
    stationIssues,
    pendingAdvisories,
    notifications,
  ] = await Promise.all([
    Feedback.countDocuments({ type: 'feedback', status: { $in: ['open', 'in_review'] } }),
    Feedback.countDocuments({ type: 'station_issue', status: { $in: ['open', 'in_review'] } }),
    Advisory.countDocuments({ reviewStatus: { $in: ['draft', 'pending_review'] } }),
    Feedback.find({ type: { $in: ['feedback', 'contact'] } })
      .sort({ createdAt: -1 })
      .limit(8)
      .lean(),
    Feedback.find({ type: 'station_issue' }).sort({ createdAt: -1 }).limit(8).lean(),
    Advisory.find({ reviewStatus: { $in: ['draft', 'pending_review'] } })
      .sort({ createdAt: -1 })
      .limit(8)
      .lean(),
    Notification.find({ audience: 'staff' }).sort({ createdAt: -1 }).limit(10).lean(),
  ]);

  res.json({
    success: true,
    data: {
      counts: {
        openFeedbackCount,
        openStationIssuesCount,
        pendingAdvisoriesCount,
      },
      providers: {
        cpcb: getCpcbProviderStatus(),
        openaq: getOpenAqProviderStatus(),
      },
      recentFeedback,
      stationIssues,
      pendingAdvisories,
      notifications,
    },
  });
});

export const getStaffProviders = asyncHandler(async (_req, res) => {
  res.json({
    success: true,
    data: {
      cpcb: getCpcbProviderStatus(),
      openaq: getOpenAqProviderStatus(),
      openMeteo: {
        provider: 'open-meteo',
        label: 'Open-Meteo Weather Context',
        configured: true,
      },
    },
  });
});

export const listStaffStationIssues = asyncHandler(async (req, res) => {
  const filter = { type: 'station_issue' };
  if (req.query.status) filter.status = req.query.status;

  const items = await Feedback.find(filter)
    .populate('assignedStaffId', 'name email')
    .sort({ createdAt: -1 })
    .limit(100)
    .lean();

  res.json({ success: true, data: { items } });
});

export const listStaffFeedback = asyncHandler(async (req, res) => {
  const filter = {};
  if (req.query.type) filter.type = req.query.type;
  if (req.query.status) filter.status = req.query.status;

  const canViewFeedback =
    hasPermission(req.user, STAFF_PERMISSIONS.VIEW_FEEDBACK) ||
    hasPermission(req.user, STAFF_PERMISSIONS.MANAGE_FEEDBACK);
  const canReviewIssues = hasPermission(req.user, STAFF_PERMISSIONS.REVIEW_ISSUES);

  if (!canViewFeedback) {
    if (canReviewIssues && req.query.type === 'station_issue') {
      filter.type = 'station_issue';
    } else if (canReviewIssues && !req.query.type) {
      filter.type = 'station_issue';
    } else {
      throw new AppError(
        `Missing required permission: ${STAFF_PERMISSIONS.VIEW_FEEDBACK}`,
        403,
        'FORBIDDEN'
      );
    }
  }

  const items = await Feedback.find(filter)
    .populate('assignedStaffId', 'name email')
    .sort({ createdAt: -1 })
    .limit(100)
    .lean();

  res.json({ success: true, data: { items } });
});

export const updateStaffFeedback = asyncHandler(async (req, res) => {
  const item = await Feedback.findById(req.params.id);
  if (!item) throw new AppError('Feedback / issue record not found', 404, 'NOT_FOUND');

  const requiredPerm =
    item.type === 'station_issue'
      ? STAFF_PERMISSIONS.REVIEW_ISSUES
      : STAFF_PERMISSIONS.MANAGE_FEEDBACK;
  if (!hasPermission(req.user, requiredPerm)) {
    throw new AppError(`Missing required permission: ${requiredPerm}`, 403, 'FORBIDDEN');
  }

  if (req.body.status) item.status = req.body.status;
  if (req.body.resolutionNotes !== undefined) item.resolutionNotes = req.body.resolutionNotes;
  item.assignedStaffId = req.user._id;
  await item.save();

  await recordAuditLog({
    actor: req.user,
    action: 'staff_feedback_updated',
    resource: 'Feedback',
    resourceId: item._id,
    metadata: { status: item.status, type: item.type },
    ipAddress: req.ip,
  });

  res.json({ success: true, data: { item } });
});

export const listStaffAdvisories = asyncHandler(async (_req, res) => {
  const advisories = await Advisory.find()
    .populate('createdBy', 'name email')
    .sort({ createdAt: -1 })
    .limit(100)
    .lean();
  res.json({ success: true, data: { advisories } });
});

export const createAdvisory = asyncHandler(async (req, res) => {
  const advisory = await Advisory.create({
    ...req.body,
    expiryDate: req.body.expiryDate ? new Date(req.body.expiryDate) : null,
    // Staff drafts go to pending_review unless admin creates directly
    reviewStatus:
      req.user.role === 'admin' && req.body.reviewStatus === 'approved'
        ? 'approved'
        : req.body.reviewStatus === 'draft'
          ? 'draft'
          : 'pending_review',
    createdBy: req.user._id,
  });

  await recordAuditLog({
    actor: req.user,
    action: 'advisory_created',
    resource: 'Advisory',
    resourceId: advisory._id,
    metadata: { reviewStatus: advisory.reviewStatus },
    ipAddress: req.ip,
  });

  res.status(201).json({ success: true, data: { advisory } });
});

export const updateAdvisory = asyncHandler(async (req, res) => {
  const advisory = await Advisory.findById(req.params.id);
  if (!advisory) throw new AppError('Advisory not found', 404, 'NOT_FOUND');

  const allowedFields = ['title', 'description', 'locationScope', 'severity', 'sourceReference', 'expiryDate'];
  for (const field of allowedFields) {
    if (req.body[field] !== undefined) {
      advisory[field] = field === 'expiryDate' && req.body[field] ? new Date(req.body[field]) : req.body[field];
    }
  }
  const canPublish =
    req.user.role === 'admin' || hasPermission(req.user, STAFF_PERMISSIONS.PUBLISH_ADVISORIES);

  if ((req.body.reviewStatus === 'approved' || req.body.reviewStatus === 'rejected') && !canPublish) {
    throw new AppError(
      `Missing required permission: ${STAFF_PERMISSIONS.PUBLISH_ADVISORIES}`,
      403,
      'FORBIDDEN'
    );
  }

  if (canPublish && req.body.reviewStatus) {
    advisory.reviewStatus = req.body.reviewStatus;
    advisory.reviewedBy = req.user._id;
  } else if (req.body.reviewStatus === 'draft' || req.body.reviewStatus === 'pending_review') {
    advisory.reviewStatus = req.body.reviewStatus;
  }
  await advisory.save();

  await recordAuditLog({
    actor: req.user,
    action: 'advisory_updated',
    resource: 'Advisory',
    resourceId: advisory._id,
    ipAddress: req.ip,
  });

  res.json({ success: true, data: { advisory } });
});

export const listContentPages = asyncHandler(async (_req, res) => {
  const pages = await ContentPage.find().sort({ updatedAt: -1 }).lean();
  res.json({ success: true, data: { pages } });
});

export const upsertContentPage = asyncHandler(async (req, res) => {
  const { slug, title, summary, body, status } = req.body;
  if (!slug || !title || !body) {
    throw new AppError('slug, title, and body are required', 400, 'VALIDATION_ERROR');
  }

  const nextStatus =
    req.user.role === 'admin' && status === 'published'
      ? 'published'
      : status === 'draft'
        ? 'draft'
        : 'pending_approval';

  const page = await ContentPage.findOneAndUpdate(
    { slug: slug.toLowerCase() },
    {
      $set: {
        title,
        summary: summary || '',
        body,
        status: nextStatus,
        updatedBy: req.user._id,
        ...(nextStatus === 'published' ? { approvedBy: req.user._id } : {}),
      },
    },
    { new: true, upsert: true }
  );

  await recordAuditLog({
    actor: req.user,
    action: 'content_page_updated',
    resource: 'ContentPage',
    resourceId: page._id,
    metadata: { slug: page.slug, status: page.status },
    ipAddress: req.ip,
  });

  res.json({ success: true, data: { page } });
});

export const getStaffActivity = asyncHandler(async (req, res) => {
  const logs = await AuditLog.find({ actorId: req.user._id })
    .sort({ createdAt: -1 })
    .limit(50)
    .lean();
  res.json({ success: true, data: { logs } });
});
