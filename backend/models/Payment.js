import mongoose from 'mongoose';

const paymentSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    orderId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Order',
      required: true,
    },
    razorpayPaymentId: {
      type: String,
      unique: true,
      sparse: true,
      index: true,
    },
    razorpayOrderId: {
      type: String,
      required: true,
      index: true,
    },
    amountPaise: {
      type: Number,
      required: true,
      min: 0,
      validate: {
        validator: Number.isInteger,
        message: 'amountPaise must be an integer value in paise',
      },
    },
    refundedAmountPaise: {
      type: Number,
      default: 0,
      min: 0,
      validate: {
        validator: Number.isInteger,
        message: 'refundedAmountPaise must be an integer value in paise',
      },
    },
    isSimulated: {
      type: Boolean,
      default: false,
    },
    currency: {
      type: String,
      default: 'INR',
    },
    gatewayMode: {
      type: String,
      enum: ['test', 'live'],
      default: 'test',
      index: true,
    },
    paymentMethodType: {
      type: String,
      default: 'unknown',
    },
    paymentStatus: {
      type: String,
      enum: ['created', 'authorized', 'captured', 'failed', 'refunded', 'partially_refunded'],
      default: 'created',
      index: true,
    },
    verifiedAt: {
      type: Date,
      default: null,
    },
    failureReason: {
      type: String,
      default: '',
    },
  },
  { timestamps: true }
);

paymentSchema.index({ userId: 1, createdAt: -1 });
paymentSchema.index(
  { orderId: 1 },
  { unique: true, partialFilterExpression: { paymentStatus: 'captured' } }
);

export const Payment = mongoose.model('Payment', paymentSchema);
