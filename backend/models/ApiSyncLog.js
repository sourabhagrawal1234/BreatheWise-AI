import mongoose from 'mongoose';

const apiSyncLogSchema = new mongoose.Schema(
  {
    provider: {
      type: String,
      enum: ['cpcb', 'openaq', 'open-meteo', 'gemini'],
      required: true,
      index: true,
    },
    city: {
      type: String,
      default: '',
      index: true,
    },
    state: {
      type: String,
      default: '',
    },
    status: {
      type: String,
      enum: ['ok', 'error', 'not_configured', 'rate_limited'],
      required: true,
      index: true,
    },
    recordsReceived: {
      type: Number,
      default: 0,
    },
    stationsUpserted: {
      type: Number,
      default: 0,
    },
    measurementsStored: {
      type: Number,
      default: 0,
    },
    durationMs: {
      type: Number,
      default: 0,
    },
    errorMessage: {
      type: String,
      default: '',
    },
    syncedAt: {
      type: Date,
      default: Date.now,
      index: true,
    },
  },
  { timestamps: true }
);

apiSyncLogSchema.index({ provider: 1, syncedAt: -1 });

export const ApiSyncLog = mongoose.model('ApiSyncLog', apiSyncLogSchema);
