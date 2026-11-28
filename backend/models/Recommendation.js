import mongoose from 'mongoose';

const recommendationSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 160,
    },
    category: {
      type: String,
      enum: ['outdoor_activity', 'indoor_air', 'commute', 'family_safety', 'routine', 'general'],
      default: 'general',
    },
    reason: {
      type: String,
      required: true,
      trim: true,
    },
    supportingData: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },
    location: {
      type: String,
      required: true,
      trim: true,
    },
    measurementTimestamp: {
      type: Date,
      default: null,
    },
    source: {
      type: String,
      default: 'rule-engine',
    },
    status: {
      type: String,
      enum: ['active', 'saved', 'dismissed'],
      default: 'active',
    },
    disclaimer: {
      type: String,
      default:
        'Educational environmental guidance only. Not a substitute for professional medical advice.',
    },
  },
  { timestamps: true }
);

recommendationSchema.index({ userId: 1, createdAt: -1 });

export const Recommendation = mongoose.model('Recommendation', recommendationSchema);
