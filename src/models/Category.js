const mongoose = require('mongoose');

const categorySchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    name: { type: String, required: true, trim: true, maxlength: 50 },
    nameLower: { type: String, required: true, lowercase: true, trim: true },
    type: { type: String, required: true, enum: ['income', 'expense', 'money_return'] },
  },
  { timestamps: true }
);

categorySchema.index({ userId: 1, nameLower: 1, type: 1 }, { unique: true });

module.exports = mongoose.model('Category', categorySchema);
