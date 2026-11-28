import mongoose from 'mongoose';

const feedbackSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
      index: true,
    },
    type: {
      type: String,
      enum: ['feedback', 'contact', 'station_issue'],
      default: 'feedback',
      index: true,
    },
    category: {
      type: String,
      required: true,
      trim: true,
      maxlength: 80,
    },
    subject: {
      type: String,
      trim: true,
      maxlength: 160,
      default: '',
    },
    message: {
      type: String,
      required: true,
      trim: true,
      maxlength: 3000,
    },
    pageReference: {
      type: String,
      trim: true,
      default: '',
    },
    stationId: {
      type: String,
      trim: true,
      default: '',
    },
    contactEmail: {
      type: String,
      trim: true,
      lowercase: true,
      default: '',
    },
    contactName: {
      type: String,
      trim: true,
      default: '',
    },
    attachmentName: {
      type: String,
      default: '',
    },
    status: {
      type: String,
      enum: ['open', 'in_review', 'resolved', 'closed'],
      default: 'open',
      index: true,
    },
    assignedStaffId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    resolutionNotes: {
      type: String,
      default: '',
    },
  },
  { timestamps: true }
);

feedbackSchema.index({ type: 1, status: 1, createdAt: -1 });

export const Feedback = mongoose.model('Feedback', feedbackSchema);
