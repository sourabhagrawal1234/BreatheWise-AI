import mongoose from 'mongoose';

const refundSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    paymentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Payment',
      required: true,
      index: true,
    },
    razorpayRefundId: {
      type: String,
      unique: true,
      sparse: true,
    },
    amountPaise: {
      type: Number,
      required: true,
      min: 1,
      validate: {
        validator: Number.isInteger,
        message: 'amountPaise must be an integer value in paise',
      },
    },
    refundType: {
      type: String,
      enum: ['full', 'partial'],
      default: 'full',
    },
    gatewayStatus: {
      type: String,
      enum: ['not_initiated', 'pending', 'processed', 'failed', 'simulated'],
      default: 'not_initiated',
    },
    isSimulated: {
      type: Boolean,
      default: false,
    },
    reason: {
      type: String,
      required: true,
      trim: true,
      maxlength: 1000,
    },
    status: {
      type: String,
      enum: ['requested', 'under_review', 'approved', 'processed', 'rejected', 'failed'],
      default: 'requested',
      index: true,
    },
    adminNotes: {
      type: String,
      default: '',
    },
    processedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    statusHistory: {
      type: [
        {
          status: String,
          note: String,
          at: { type: Date, default: Date.now },
        },
      ],
      default: [],
    },
  },
  { timestamps: true }
);

export const Refund = mongoose.model('Refund', refundSchema);
