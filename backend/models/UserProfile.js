import mongoose from 'mongoose';

const userProfileSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      unique: true,
      index: true,
    },
    preferredLanguage: {
      type: String,
      enum: ['en', 'hi'],
      default: 'en',
    },
    preferredCity: {
      type: String,
      trim: true,
      default: '',
    },
    preferredState: {
      type: String,
      trim: true,
      default: '',
    },
    profileVisibility: {
      type: String,
      enum: ['private', 'household'],
      default: 'private',
    },
    consentAnalytics: {
      type: Boolean,
      default: false,
    },
    consentEmailAlerts: {
      type: Boolean,
      default: false,
    },
    notificationSettings: {
      inAppAlerts: { type: Boolean, default: true },
      emailAlerts: { type: Boolean, default: false },
      alertCategories: {
        type: [String],
        default: ['advisories', 'saved_location_updates', 'reminders', 'system'],
      },
      frequency: {
        type: String,
        enum: ['immediate', 'daily_digest', 'weekly_digest'],
        default: 'immediate',
      },
      watchedCities: {
        type: [String],
        default: [],
      },
    },
  },
  { timestamps: true }
);

export const UserProfile = mongoose.model('UserProfile', userProfileSchema);
