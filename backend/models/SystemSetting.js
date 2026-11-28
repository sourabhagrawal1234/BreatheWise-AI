import mongoose from 'mongoose';

const systemSettingSchema = new mongoose.Schema(
  {
    key: {
      type: String,
      required: true,
      unique: true,
      default: 'global',
    },
    appTitle: { type: String, default: 'BreatheWise AI' },
    tagline: {
      type: String,
      default: 'Your Intelligent Urban Air Quality & Family Safety Assistant',
    },
    maintenanceMode: { type: Boolean, default: false },
    maintenanceMessage: {
      type: String,
      default: 'BreatheWise AI is undergoing scheduled maintenance. Please check back shortly.',
    },
    freshnessThresholds: {
      freshMinutes: { type: Number, default: 90 },
      delayedMinutes: { type: Number, default: 360 },
      staleMinutes: { type: Number, default: 1440 },
    },
    aiModelConfig: {
      model: { type: String, default: 'gemini-2.5-flash' },
      freeDailyLimit: { type: Number, default: 15 },
      plusDailyLimit: { type: Number, default: 200 },
    },
    publicFeatures: {
      enableMap: { type: Boolean, default: true },
      enableWeatherContext: { type: Boolean, default: true },
      enableRegistration: { type: Boolean, default: true },
      enableCoupons: { type: Boolean, default: true },
    },
    supportedLanguages: {
      type: [String],
      default: ['en', 'hi'],
    },
  },
  { timestamps: true }
);

export const SystemSetting = mongoose.model('SystemSetting', systemSettingSchema);
