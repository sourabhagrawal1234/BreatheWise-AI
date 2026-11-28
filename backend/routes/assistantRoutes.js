import { Router } from 'express';
import {
  chatWithAssistant,
  listConversations,
  getConversationMessages,
  deleteConversation,
} from '../controllers/assistantController.js';
import { authenticate } from '../middleware/auth.js';
import { assistantLimiter } from '../middleware/rateLimiter.js';
import { validateBody } from '../middleware/validate.js';
import { assistantChatSchema } from '../validators/schemas.js';

const router = Router();

router.use(authenticate);

router.post('/chat', assistantLimiter, validateBody(assistantChatSchema), chatWithAssistant);
router.get('/conversations', listConversations);
router.get('/conversations/:id', getConversationMessages);
router.delete('/conversations/:id', deleteConversation);

export default router;
