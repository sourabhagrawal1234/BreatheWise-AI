import { Router } from 'express';
import {
  getStaffDashboard,
  getStaffProviders,
  listStaffFeedback,
  listStaffStationIssues,
  updateStaffFeedback,
  listStaffAdvisories,
  createAdvisory,
  updateAdvisory,
  listContentPages,
  upsertContentPage,
  getStaffActivity,
} from '../controllers/staffController.js';
import { authenticate, requireRoles, requirePermission, requireAnyPermission } from '../middleware/auth.js';
import { STAFF_PERMISSIONS } from '../config/permissions.js';
import { validateBody } from '../middleware/validate.js';
import { advisorySchema } from '../validators/schemas.js';

const router = Router();

router.use(authenticate, requireRoles('staff', 'admin'));

router.get('/dashboard', requirePermission(STAFF_PERMISSIONS.VIEW_DASHBOARD), getStaffDashboard);
router.get('/providers', requirePermission(STAFF_PERMISSIONS.VIEW_PROVIDER_STATUS), getStaffProviders);
router.get('/station-issues', requirePermission(STAFF_PERMISSIONS.REVIEW_ISSUES), listStaffStationIssues);
router.get(
  '/feedback',
  requireAnyPermission(
    STAFF_PERMISSIONS.VIEW_FEEDBACK,
    STAFF_PERMISSIONS.MANAGE_FEEDBACK,
    STAFF_PERMISSIONS.REVIEW_ISSUES
  ),
  listStaffFeedback
);
router.put(
  '/feedback/:id',
  requireAnyPermission(STAFF_PERMISSIONS.MANAGE_FEEDBACK, STAFF_PERMISSIONS.REVIEW_ISSUES),
  updateStaffFeedback
);
router.get(
  '/advisories',
  requireAnyPermission(
    STAFF_PERMISSIONS.VIEW_ADVISORIES,
    STAFF_PERMISSIONS.DRAFT_ADVISORIES,
    STAFF_PERMISSIONS.PUBLISH_ADVISORIES
  ),
  listStaffAdvisories
);
router.post(
  '/advisories',
  requirePermission(STAFF_PERMISSIONS.DRAFT_ADVISORIES),
  validateBody(advisorySchema),
  createAdvisory
);
router.put(
  '/advisories/:id',
  requireAnyPermission(STAFF_PERMISSIONS.DRAFT_ADVISORIES, STAFF_PERMISSIONS.PUBLISH_ADVISORIES),
  validateBody(advisorySchema.partial()),
  updateAdvisory
);
router.get(
  '/content',
  requireAnyPermission(STAFF_PERMISSIONS.VIEW_CONTENT, STAFF_PERMISSIONS.MANAGE_CONTENT),
  listContentPages
);
router.put('/content', requirePermission(STAFF_PERMISSIONS.MANAGE_CONTENT), upsertContentPage);
router.get('/activity', requirePermission(STAFF_PERMISSIONS.VIEW_ACTIVITY), getStaffActivity);

export default router;
