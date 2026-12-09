const mongoose = require('mongoose');

const recurringTransactionSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    categoryId: { type: mongoose.Schema.Types.ObjectId, ref: 'Category', required: true },
    amountPaise: { type: Number, required: true, min: 1 },
    type: { type: String, required: true, enum: ['income', 'expense', 'money_return'] },
    description: { type: String, default: '', trim: true, maxlength: 255 },
    frequency: { type: String, required: true, enum: ['daily', 'weekly', 'monthly', 'yearly'] },
    startDate: { type: String, required: true },   // YYYY-MM-DD
    nextRunDate: { type: String, required: true }, // YYYY-MM-DD
    endDate: { type: String, default: null },      // YYYY-MM-DD | null
    lastRunDate: { type: String, default: null },  // YYYY-MM-DD | null
    active: { type: Boolean, required: true, default: true },
  },
  { timestamps: true }
);

recurringTransactionSchema.index({ userId: 1, active: 1, nextRunDate: 1 });

module.exports = mongoose.model('RecurringTransaction', recurringTransactionSchema);
