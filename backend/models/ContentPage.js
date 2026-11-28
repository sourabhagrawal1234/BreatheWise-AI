import mongoose from 'mongoose';

const contentPageSchema = new mongoose.Schema(
  {
    slug: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },
    title: { type: String, required: true, trim: true },
    summary: { type: String, default: '' },
    body: { type: String, required: true },
    status: {
      type: String,
      enum: ['draft', 'pending_approval', 'published'],
      default: 'published',
    },
    updatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    approvedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
  },
  { timestamps: true }
);

export const ContentPage = mongoose.model('ContentPage', contentPageSchema);
