import { Router } from 'express';
import {
  submitPublicFeedback,
  getPublicSettings,
  globalSearch,
} from '../controllers/publicController.js';
import { optionalAuth } from '../middleware/auth.js';
import { publicSubmissionLimiter } from '../middleware/rateLimiter.js';
import { validateBody } from '../middleware/validate.js';
import { feedbackSchema } from '../validators/schemas.js';

const router = Router();

router.get('/settings', getPublicSettings);
router.get('/search', globalSearch);
router.post(
  '/feedback',
  publicSubmissionLimiter,
  optionalAuth,
  validateBody(feedbackSchema),
  submitPublicFeedback
);

export default router;
