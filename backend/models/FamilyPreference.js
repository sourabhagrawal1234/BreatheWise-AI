import mongoose from 'mongoose';

const familyPreferenceSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      unique: true,
      index: true,
    },
    householdSize: {
      type: Number,
      min: 1,
      max: 25,
      default: 1,
    },
    childrenPresent: {
      type: Boolean,
      default: false,
    },
    olderAdultsPresent: {
      type: Boolean,
      default: false,
    },
    sensitiveGroupPrecautions: {
      type: Boolean,
      default: false,
    },
    outdoorWorkerPreference: {
      type: Boolean,
      default: false,
    },
    generalRequirements: {
      type: String,
      trim: true,
      maxlength: 500,
      default: '',
    },
    householdProfiles: {
      type: [
        {
          label: { type: String, trim: true, maxlength: 60 },
          ageGroup: {
            type: String,
            enum: ['child', 'adult', 'older_adult'],
            default: 'adult',
          },
          sensitivityFlag: { type: Boolean, default: false },
          outdoorRoutine: { type: String, trim: true, maxlength: 120 },
        },
      ],
      default: [],
    },
  },
  { timestamps: true }
);

export const FamilyPreference = mongoose.model('FamilyPreference', familyPreferenceSchema);
