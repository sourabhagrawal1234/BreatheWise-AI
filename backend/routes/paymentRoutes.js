import { Router } from 'express';
import {
  listPlans,
  createOrder,
  verifyPayment,
  getOrderStatus,
  handleRazorpayWebhook,
  getPaymentHistory,
  getPaymentById,
  getCurrentSubscription,
  getSubscriptionHistory,
  cancelSubscription,
  createRecurringSubscription,
  requestRefund,
  listRefunds,
  getRefundById,
  listInvoices,
  getInvoiceById,
  downloadInvoicePdf,
} from '../controllers/paymentController.js';
import { authenticate } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import {
  createOrderSchema,
  verifyPaymentSchema,
  refundRequestSchema,
} from '../validators/schemas.js';

const router = Router();

// Public pricing plans
router.get('/plans', listPlans);

// Razorpay webhook (verified via raw body HMAC-SHA256 signature)
router.post('/webhooks/razorpay', handleRazorpayWebhook);

// Payment routes
router.post('/payments/create-order', authenticate, validateBody(createOrderSchema), createOrder);
router.post('/payments/verify', authenticate, validateBody(verifyPaymentSchema), verifyPayment);
router.get('/payments/status/:orderId', authenticate, getOrderStatus);
router.get('/payments/history', authenticate, getPaymentHistory);
router.post('/payments/refund-request', authenticate, validateBody(refundRequestSchema), requestRefund);
router.get('/payments/refunds', authenticate, listRefunds);
router.get('/payments/:id', authenticate, getPaymentById);

// Subscriptions routes
router.post('/subscriptions/create', authenticate, createRecurringSubscription);
router.get('/subscriptions/current', authenticate, getCurrentSubscription);
router.get('/subscriptions/history', authenticate, getSubscriptionHistory);
router.post('/subscriptions/cancel', authenticate, cancelSubscription);

// Refunds routes
router.post('/refunds/request', authenticate, validateBody(refundRequestSchema), requestRefund);
router.get('/refunds', authenticate, listRefunds);
router.get('/refunds/:id', authenticate, getRefundById);

// Invoices routes
router.get('/invoices', authenticate, listInvoices);
router.get('/invoices/:id', authenticate, getInvoiceById);
router.get('/invoices/:id/download', authenticate, downloadInvoicePdf);

export default router;
