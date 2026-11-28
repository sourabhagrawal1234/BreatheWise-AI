import mongoose from 'mongoose';

const planSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    slug: { type: String, required: true, unique: true, lowercase: true, trim: true, index: true },
    tier: {
      type: String,
      enum: ['FREE', 'PLUS', 'FAMILY'],
      required: true,
      index: true,
    },
    description: { type: String, required: true, trim: true },
    amountPaise: {
      type: Number,
      required: true,
      min: 0,
      validate: {
        validator: Number.isInteger,
        message: 'amountPaise must be an integer value in paise',
      },
    },
    currency: { type: String, default: 'INR' },
    interval: {
      type: String,
      enum: ['free', 'monthly', 'yearly'],
      required: true,
    },
    billingType: {
      type: String,
      enum: ['free', 'one_time_period', 'subscription'],
      default: 'one_time_period',
    },
    durationDays: { type: Number, default: 30 },
    features: { type: [String], default: [] },
    limits: {
      maxSavedLocations: { type: Number, default: 1 },
      maxAiMessagesPerDay: { type: Number, default: 15 },
      detailedPdfReports: { type: Boolean, default: false },
      extendedHistoryDays: { type: Number, default: 7 },
      householdProfilesLimit: { type: Number, default: 1 },
      customAlerts: { type: Boolean, default: false },
    },
    isActive: { type: Boolean, default: true, index: true },
  },
  { timestamps: true }
);

export const Plan = mongoose.model('Plan', planSchema);
