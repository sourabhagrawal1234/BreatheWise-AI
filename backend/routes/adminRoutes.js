import { Router } from 'express';
import {
  getAdminDashboard,
  listUsers,
  getUserDetails,
  updateUserByAdmin,
  listStaff,
  createStaff,
  updateStaff,
  listAllPlansAdmin,
  upsertPlanAdmin,
  listAdminPayments,
  listAdminSubscriptions,
  listAdminInvoices,
  listAdminRefunds,
  processRefundByAdmin,
  reconcileRefundByAdmin,
  listCouponsAdmin,
  createCouponAdmin,
  listAdminStations,
  updateAdminStation,
  listAuditLogs,
  getAdminReports,
  getAdminSettings,
  updateAdminSettings,
  reviewAdvisoryByAdmin,
} from '../controllers/adminController.js';
import { listStaffAdvisories, listStaffFeedback, updateStaffFeedback } from '../controllers/staffController.js';
import { authenticate, requireRoles } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import { createStaffSchema } from '../validators/schemas.js';

const router = Router();

router.use(authenticate, requireRoles('admin'));

router.get('/dashboard', getAdminDashboard);
router.get('/users', listUsers);
router.get('/users/:id', getUserDetails);
router.put('/users/:id', updateUserByAdmin);

router.get('/staff', listStaff);
router.post('/staff', validateBody(createStaffSchema), createStaff);
router.put('/staff/:id', updateStaff);

router.get('/plans', listAllPlansAdmin);
router.post('/plans', upsertPlanAdmin);
router.put('/plans/:id', upsertPlanAdmin);

router.get('/payments', listAdminPayments);
router.get('/subscriptions', listAdminSubscriptions);
router.get('/invoices', listAdminInvoices);
router.get('/refunds', listAdminRefunds);
router.post('/refunds/:id/process', processRefundByAdmin);
router.post('/refunds/:id/reconcile', reconcileRefundByAdmin);

router.get('/coupons', listCouponsAdmin);
router.post('/coupons', createCouponAdmin);

router.get('/stations', listAdminStations);
router.put('/stations/:id', updateAdminStation);

router.get('/advisories', listStaffAdvisories);
router.put('/advisories/:id/review', reviewAdvisoryByAdmin);

router.get('/feedback', listStaffFeedback);
router.put('/feedback/:id', updateStaffFeedback);

router.get('/audit-logs', listAuditLogs);
router.get('/reports', getAdminReports);
router.get('/settings', getAdminSettings);
router.put('/settings', updateAdminSettings);

export default router;
