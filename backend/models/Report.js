import mongoose from 'mongoose';

const reportSchema = new mongoose.Schema(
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
    location: {
      city: String,
      state: String,
      stationId: String,
      provider: String,
    },
    reportType: {
      type: String,
      enum: ['air_quality_summary', 'historical_comparison', 'family_safety_plan'],
      default: 'air_quality_summary',
    },
    summaryData: {
      type: mongoose.Schema.Types.Mixed,
      required: true,
    },
    sources: {
      type: [String],
      default: [],
    },
    limitations: {
      type: [String],
      default: [],
    },
    shareToken: {
      type: String,
      unique: true,
      sparse: true,
    },
    isPublicShared: {
      type: Boolean,
      default: false,
    },
  },
  { timestamps: true }
);

reportSchema.index({ userId: 1, createdAt: -1 });

export const Report = mongoose.model('Report', reportSchema);
