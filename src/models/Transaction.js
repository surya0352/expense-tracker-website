const mongoose = require('mongoose');

const transactionSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    categoryId: { type: mongoose.Schema.Types.ObjectId, ref: 'Category', required: true },
    amountPaise: { type: Number, required: true, min: 1 },
    type: { type: String, required: true, enum: ['income', 'expense', 'money_return'] },
    transactionDate: { type: String, required: true }, // YYYY-MM-DD
    description: { type: String, default: '', trim: true, maxlength: 255 },
    recurringId: { type: mongoose.Schema.Types.ObjectId, ref: 'RecurringTransaction', default: null },
  },
  { timestamps: true }
);

transactionSchema.index({ userId: 1, transactionDate: -1, _id: -1 });

module.exports = mongoose.model('Transaction', transactionSchema);
