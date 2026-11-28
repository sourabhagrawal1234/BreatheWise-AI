import { Router } from 'express';
import {
  getProfile,
  updateProfile,
  deleteAccountData,
  getFamilyPreferences,
  updateFamilyPreferences,
  deleteFamilyPreferences,
  listSavedLocations,
  createSavedLocation,
  updateSavedLocation,
  deleteSavedLocation,
  listRecommendations,
  generateRecommendations,
  updateRecommendationStatus,
  deleteRecommendation,
  generateDailyRoutine,
  calculateImpact,
  listReports,
  createReport,
  downloadReportPdf,
  listNotifications,
  markNotificationRead,
  markAllNotificationsRead,
  listSupportTickets,
  createSupportTicket,
} from '../controllers/userController.js';
import { authenticate } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import {
  profileUpdateSchema,
  familyPreferenceSchema,
  savedLocationSchema,
} from '../validators/schemas.js';

const router = Router();

router.get('/profile', authenticate, getProfile);
router.put('/profile', authenticate, validateBody(profileUpdateSchema), updateProfile);
router.delete('/profile/account', authenticate, deleteAccountData);
router.get('/profile/family-preferences', authenticate, getFamilyPreferences);
router.put(
  '/profile/family-preferences',
  authenticate,
  validateBody(familyPreferenceSchema),
  updateFamilyPreferences
);
router.delete('/profile/family-preferences', authenticate, deleteFamilyPreferences);

router.get('/locations', authenticate, listSavedLocations);
router.post('/locations', authenticate, validateBody(savedLocationSchema), createSavedLocation);
router.put('/locations/:id', authenticate, validateBody(savedLocationSchema), updateSavedLocation);
router.delete('/locations/:id', authenticate, deleteSavedLocation);

router.get('/recommendations', authenticate, listRecommendations);
router.post('/recommendations/generate', authenticate, generateRecommendations);
router.patch('/recommendations/:id', authenticate, updateRecommendationStatus);
router.delete('/recommendations/:id', authenticate, deleteRecommendation);

router.post('/routine/generate', authenticate, generateDailyRoutine);
router.post('/impact/calculate', authenticate, calculateImpact);

router.get('/reports', authenticate, listReports);
router.post('/reports', authenticate, createReport);
router.get('/reports/:id/download', authenticate, downloadReportPdf);

router.get('/notifications', authenticate, listNotifications);
router.patch('/notifications/:id/read', authenticate, markNotificationRead);
router.post('/notifications/read-all', authenticate, markAllNotificationsRead);

router.get('/support/tickets', authenticate, listSupportTickets);
router.post('/support/tickets', authenticate, createSupportTicket);

export default router;
