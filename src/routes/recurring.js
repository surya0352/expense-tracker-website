const express = require('express');
const Category = require('../models/Category');
const RecurringTransaction = require('../models/RecurringTransaction');
const { requireAuth } = require('../middleware/auth');
const { processDueRecurring } = require('../services/recurring');
const { getOwned } = require('../utils/ownership');
const { HttpError } = require('../utils/httpError');
const { toPaise, fromPaise } = require('../utils/money');
const { isValidDateISO } = require('../utils/dates');

const router = express.Router();
router.use(requireAuth);

const FREQUENCIES = new Set(['daily', 'weekly', 'monthly', 'yearly']);
const VALID_TYPES = new Set(['income', 'expense', 'money_return']);

function recurringOut(r, catName) {
  return {
    id: String(r._id),
    category_id: String(r.categoryId._id || r.categoryId),
    category_name: catName ?? r.categoryId?.name ?? '',
    amount: fromPaise(r.amountPaise),
    type: r.type,
    description: r.description || '',
    frequency: r.frequency,
    start_date: r.startDate,
    next_run_date: r.nextRunDate,
    end_date: r.endDate || null,
    last_run_date: r.lastRunDate || null,
    active: Boolean(r.active),
  };
}

router.get('/', async (req, res, next) => {
  try {
    await processDueRecurring(req.user._id);
    const rules = await RecurringTransaction.find({ userId: req.user._id })
      .sort({ active: -1, nextRunDate: 1, _id: -1 })
      .populate('categoryId', 'name');
    res.json(rules.map((r) => recurringOut(r)));
  } catch (err) {
    next(err);
  }
});

router.post('/', async (req, res, next) => {
  try {
    const type = req.body?.type;
    const frequency = req.body?.frequency;
    const startDate = req.body?.start_date;
    const endDate = req.body?.end_date ? String(req.body.end_date) : null;
    const description = typeof req.body?.description === 'string' ? req.body.description.trim() : '';

    if (!VALID_TYPES.has(type)) {
      throw new HttpError(422, "type must be 'income', 'expense', or 'money_return'");
    }
    if (!FREQUENCIES.has(frequency)) {
      throw new HttpError(422, 'frequency must be daily, weekly, monthly, or yearly');
    }
    if (!isValidDateISO(startDate)) {
      throw new HttpError(422, 'start_date must be a valid YYYY-MM-DD date');
    }
    if (endDate !== null) {
      if (!isValidDateISO(endDate)) throw new HttpError(422, 'end_date must be a valid YYYY-MM-DD date');
      if (endDate < startDate) throw new HttpError(422, 'end_date must not be before start_date');
    }
    if (description.length > 255) {
      throw new HttpError(422, 'description must be at most 255 characters');
    }

    let amountPaise;
    try {
      amountPaise = toPaise(req.body?.amount, { field: 'amount' });
    } catch (e) {
      throw new HttpError(422, e.message);
    }

    const cat = await getOwned(Category, req.body?.category_id, req.user._id, 'Category');
    if (cat.type !== type) {
      throw new HttpError(400, 'Category type does not match the transaction type');
    }

    const rule = await RecurringTransaction.create({
      userId: req.user._id,
      categoryId: cat._id,
      amountPaise,
      type,
      description,
      frequency,
      startDate,
      nextRunDate: startDate,
      endDate,
      active: true,
    });

    await processDueRecurring(req.user._id);
    const refreshed = await RecurringTransaction.findById(rule._id).populate('categoryId', 'name');
    res.status(201).json(recurringOut(refreshed));
  } catch (err) {
    next(err);
  }
});

router.put('/:id', async (req, res, next) => {
  try {
    const rule = await getOwned(RecurringTransaction, req.params.id, req.user._id, 'RecurringTransaction');

    const nextType = req.body?.type ?? rule.type;
    if (!VALID_TYPES.has(nextType)) {
      throw new HttpError(422, "type must be 'income', 'expense', or 'money_return'");
    }

    const nextCategoryId = req.body?.category_id ?? rule.categoryId;
    const cat = await getOwned(Category, nextCategoryId, req.user._id, 'Category');
    if (cat.type !== nextType) {
      throw new HttpError(400, 'Category type does not match the transaction type');
    }

    if (req.body?.amount !== undefined) {
      try {
        rule.amountPaise = toPaise(req.body.amount, { field: 'amount' });
      } catch (e) {
        throw new HttpError(422, e.message);
      }
    }

    if (req.body?.frequency !== undefined) {
      if (!FREQUENCIES.has(req.body.frequency)) {
        throw new HttpError(422, 'frequency must be daily, weekly, monthly, or yearly');
      }
      rule.frequency = req.body.frequency;
    }

    if (req.body?.description !== undefined) {
      const desc = typeof req.body.description === 'string' ? req.body.description.trim() : '';
      if (desc.length > 255) throw new HttpError(422, 'description must be at most 255 characters');
      rule.description = desc;
    }

    if (req.body?.next_run_date !== undefined) {
      if (!isValidDateISO(req.body.next_run_date)) {
        throw new HttpError(422, 'next_run_date must be a valid YYYY-MM-DD date');
      }
      rule.nextRunDate = req.body.next_run_date;
    }

    if (req.body?.end_date !== undefined) {
      const endDate = req.body.end_date ? String(req.body.end_date) : null;
      if (endDate !== null) {
        if (!isValidDateISO(endDate)) throw new HttpError(422, 'end_date must be a valid YYYY-MM-DD date');
        if (endDate < rule.startDate) throw new HttpError(422, 'end_date must not be before start_date');
      }
      rule.endDate = endDate;
    }

    if (req.body?.active !== undefined) {
      rule.active = Boolean(req.body.active);
    }

    rule.categoryId = cat._id;
    rule.type = nextType;
    await rule.save();

    if (rule.active) {
      await processDueRecurring(req.user._id);
    }
    const refreshed = await RecurringTransaction.findById(rule._id).populate('categoryId', 'name');
    res.json(recurringOut(refreshed));
  } catch (err) {
    next(err);
  }
});

router.delete('/:id', async (req, res, next) => {
  try {
    const rule = await getOwned(RecurringTransaction, req.params.id, req.user._id, 'RecurringTransaction');
    await rule.deleteOne();
    res.status(204).end();
  } catch (err) {
    next(err);
  }
});

module.exports = router;
