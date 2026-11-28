import mongoose from 'mongoose';

const orderSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    planId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Plan',
      required: true,
    },
    planSnapshot: {
      name: String,
      slug: String,
      tier: String,
      interval: String,
      durationDays: Number,
      baseAmountPaise: Number,
    },
    couponCode: {
      type: String,
      default: '',
    },
    discountPaise: {
      type: Number,
      default: 0,
      min: 0,
    },
    taxPaise: {
      type: Number,
      default: 0,
      min: 0,
    },
    internalOrderId: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    razorpayOrderId: {
      type: String,
      unique: true,
      sparse: true,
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
    status: {
      type: String,
      enum: ['created', 'pending_verification', 'paid', 'failed', 'cancelled'],
      default: 'created',
      index: true,
    },
  },
  { timestamps: true }
);

orderSchema.index({ userId: 1, createdAt: -1 });

export const Order = mongoose.model('Order', orderSchema);
