import mongoose from 'mongoose';

const invoiceSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    paymentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Payment',
      required: true,
      unique: true,
      index: true,
    },
    invoiceNumber: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    documentType: {
      type: String,
      enum: ['payment_receipt', 'tax_invoice'],
      default: 'payment_receipt',
    },
    billingDetails: {
      customerName: String,
      customerEmail: String,
      merchantName: String,
      merchantAddress: String,
      merchantGstin: String,
      planName: String,
      planInterval: String,
    },
    taxDetails: {
      baseAmountPaise: Number,
      discountPaise: Number,
      taxRatePercent: Number,
      taxAmountPaise: Number,
      note: String,
    },
    amountPaise: {
      type: Number,
      required: true,
    },
    currency: {
      type: String,
      default: 'INR',
    },
    generatedAt: {
      type: Date,
      default: Date.now,
    },
    invoiceStatus: {
      type: String,
      enum: ['issued', 'void', 'refunded', 'partially_refunded'],
      default: 'issued',
    },
  },
  { timestamps: true }
);

export const Invoice = mongoose.model('Invoice', invoiceSchema);
