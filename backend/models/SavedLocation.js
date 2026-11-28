import mongoose from 'mongoose';

const savedLocationSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    label: {
      type: String,
      required: true,
      trim: true,
      maxlength: 80,
    },
    city: {
      type: String,
      required: true,
      trim: true,
      maxlength: 100,
    },
    state: {
      type: String,
      trim: true,
      maxlength: 100,
      default: '',
    },
    country: {
      type: String,
      trim: true,
      default: 'India',
    },
    stationId: {
      type: String,
      trim: true,
      default: '',
    },
    provider: {
      type: String,
      enum: ['cpcb', 'openaq', 'open-meteo', 'auto'],
      default: 'auto',
    },
    latitude: {
      type: Number,
      default: null,
    },
    longitude: {
      type: Number,
      default: null,
    },
    isDefault: {
      type: Boolean,
      default: false,
    },
  },
  { timestamps: true }
);

savedLocationSchema.index({ userId: 1, isDefault: 1 });
savedLocationSchema.index({ userId: 1, city: 1, stationId: 1 });

export const SavedLocation = mongoose.model('SavedLocation', savedLocationSchema);
