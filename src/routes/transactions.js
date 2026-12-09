const express = require('express');
const mongoose = require('mongoose');
const Category = require('../models/Category');
const Transaction = require('../models/Transaction');
const { requireAuth } = require('../middleware/auth');
const { processDueRecurring } = require('../services/recurring');
const { getOwned } = require('../utils/ownership');
const { HttpError } = require('../utils/httpError');
const { toPaise, fromPaise } = require('../utils/money');
const { isValidDateISO } = require('../utils/dates');

const router = express.Router();
router.use(requireAuth);

const VALID_TYPES = new Set(['income', 'expense', 'money_return']);

function txOut(t, catMap) {
  const cid = String(t.categoryId._id || t.categoryId);
  const cname = t.categoryId?.name || (catMap ? catMap.get(cid) : '') || '';
  return {
    id: String(t._id),
    category_id: cid,
    category_name: cname,
    amount: fromPaise(t.amountPaise),
    type: t.type,
    transaction_date: t.transactionDate,
    description: t.description || '',
    recurring_id: t.recurringId ? String(t.recurringId) : null,
  };
}

function escapeRegex(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function buildFilter(userId, q) {
  const filter = { userId };

  if (q.type !== undefined && q.type !== '') {
    if (!VALID_TYPES.has(q.type)) {
      throw new HttpError(422, "type must be 'income', 'expense', or 'money_return'");
    }
    filter.type = q.type;
  }

  if (q.category_id !== undefined && q.category_id !== '') {
    if (!mongoose.Types.ObjectId.isValid(q.category_id)) {
      throw new HttpError(422, 'Invalid category_id');
    }
    filter.categoryId = new mongoose.Types.ObjectId(q.category_id);
  }

  const start = q.start !== undefined && q.start !== '' ? String(q.start) : null;
  const end = q.end !== undefined && q.end !== '' ? String(q.end) : null;
  if (start && !isValidDateISO(start)) throw new HttpError(422, 'start must be YYYY-MM-DD');
  if (end && !isValidDateISO(end)) throw new HttpError(422, 'end must be YYYY-MM-DD');
  if (start && end && end < start) throw new HttpError(422, 'end must not be before start');
  if (start || end) {
    filter.transactionDate = {};
    if (start) filter.transactionDate.$gte = start;
    if (end) filter.transactionDate.$lte = end;
  }

  if (q.q !== undefined && q.q !== '') {
    const search = String(q.q);
    if (search.length > 100) throw new HttpError(422, 'Search query must be at most 100 characters');
    filter.description = { $regex: escapeRegex(search), $options: 'i' };
  }

  return filter;
}

function csvSafe(value) {
  const str = String(value ?? '');
  const trimmed = str.trimStart();
  const unsafe = (s) => ['=', '+', '-', '@', '\t', '\r'].includes(s.charAt(0));
  const guarded = unsafe(str) || unsafe(trimmed) ? `'${str}` : str;
  if (/[",\n\r]/.test(guarded)) {
    return `"${guarded.replace(/"/g, '""')}"`;
  }
  return guarded;
}

async function parseTxBody(body, userId) {
  const categoryId = body?.category_id;
  const type = body?.type;
  const transactionDate = body?.transaction_date;
  const description = typeof body?.description === 'string' ? body.description.trim() : '';

  if (!VALID_TYPES.has(type)) {
    throw new HttpError(422, "type must be 'income', 'expense', or 'money_return'");
  }
  if (!isValidDateISO(transactionDate)) {
    throw new HttpError(422, 'transaction_date must be a valid YYYY-MM-DD date');
  }
  if (description.length > 255) {
    throw new HttpError(422, 'description must be at most 255 characters');
  }

  let amountPaise;
  try {
    amountPaise = toPaise(body?.amount, { field: 'amount' });
  } catch (e) {
    throw new HttpError(422, e.message);
  }

  const cat = await getOwned(Category, categoryId, userId, 'Category');
  if (cat.type !== type) {
    throw new HttpError(400, 'Category type does not match the transaction type');
  }

  return { cat, amountPaise, type, transactionDate, description };
}

router.get('/', async (req, res, next) => {
  try {
    await processDueRecurring(req.user._id);
    const page = Number(req.query.page ?? 1);
    const pageSize = Number(req.query.page_size ?? 20);
    if (!Number.isInteger(page) || page < 1) throw new HttpError(422, 'page must be >= 1');
    if (!Number.isInteger(pageSize) || pageSize < 1 || pageSize > 100) {
      throw new HttpError(422, 'page_size must be between 1 and 100');
    }

    const filter = buildFilter(req.user._id, req.query);
    const [total, rows] = await Promise.all([
      Transaction.countDocuments(filter),
      Transaction.find(filter)
        .sort({ transactionDate: -1, _id: -1 })
        .skip((page - 1) * pageSize)
        .limit(pageSize)
        .populate('categoryId', 'name'),
    ]);

    res.json({
      items: rows.map((t) => txOut(t)),
      total,
      page,
      page_size: pageSize,
    });
  } catch (err) {
    next(err);
  }
});

router.get('/export/csv', async (req, res, next) => {
  try {
    await processDueRecurring(req.user._id);
    const filter = buildFilter(req.user._id, req.query);
    const rows = await Transaction.find(filter)
      .sort({ transactionDate: -1, _id: -1 })
      .populate('categoryId', 'name');

    const lines = ['Date,Type,Category,Amount,Description'];
    for (const t of rows) {
      const catName = t.categoryId?.name || '';
      lines.push([
        t.transactionDate,
        t.type,
        csvSafe(catName),
        fromPaise(t.amountPaise).toFixed(2),
        csvSafe(t.description || ''),
      ].join(','));
    }

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="transactions.csv"');
    res.send(lines.join('\r\n') + '\r\n');
  } catch (err) {
    next(err);
  }
});

router.post('/', async (req, res, next) => {
  try {
    const { cat, amountPaise, type, transactionDate, description } = await parseTxBody(req.body, req.user._id);
    const tx = await Transaction.create({
      userId: req.user._id,
      categoryId: cat._id,
      amountPaise,
      type,
      transactionDate,
      description,
    });
    const catMap = new Map([[String(cat._id), cat.name]]);
    res.status(201).json(txOut(tx, catMap));
  } catch (err) {
    next(err);
  }
});

router.get('/:id', async (req, res, next) => {
  try {
    const tx = await getOwned(Transaction, req.params.id, req.user._id, 'Transaction');
    await tx.populate('categoryId', 'name');
    res.json(txOut(tx));
  } catch (err) {
    next(err);
  }
});

router.put('/:id', async (req, res, next) => {
  try {
    const tx = await getOwned(Transaction, req.params.id, req.user._id, 'Transaction');
    const { cat, amountPaise, type, transactionDate, description } = await parseTxBody(req.body, req.user._id);
    tx.categoryId = cat._id;
    tx.amountPaise = amountPaise;
    tx.type = type;
    tx.transactionDate = transactionDate;
    tx.description = description;
    await tx.save();
    const catMap = new Map([[String(cat._id), cat.name]]);
    res.json(txOut(tx, catMap));
  } catch (err) {
    next(err);
  }
});

router.delete('/:id', async (req, res, next) => {
  try {
    const tx = await getOwned(Transaction, req.params.id, req.user._id, 'Transaction');
    await tx.deleteOne();
    res.status(204).end();
  } catch (err) {
    next(err);
  }
});

module.exports = router;
