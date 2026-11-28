import mongoose from 'mongoose';

const webhookEventSchema = new mongoose.Schema(
  {
    provider: {
      type: String,
      default: 'razorpay',
      index: true,
    },
    eventId: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    eventType: {
      type: String,
      required: true,
      index: true,
    },
    relatedPaymentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Payment',
      default: null,
    },
    processedAt: {
      type: Date,
      default: Date.now,
    },
    processingStatus: {
      type: String,
      enum: ['processed', 'duplicate_ignored', 'ignored_unhandled', 'failed'],
      default: 'processed',
    },
    result: {
      type: String,
      default: '',
    },
  },
  { timestamps: true }
);

export const WebhookEvent = mongoose.model('WebhookEvent', webhookEventSchema);
