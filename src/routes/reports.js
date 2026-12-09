const express = require('express');
const Transaction = require('../models/Transaction');
const { requireAuth } = require('../middleware/auth');
const { processDueRecurring } = require('../services/recurring');
const { HttpError } = require('../utils/httpError');
const { fromPaise } = require('../utils/money');
const { addMonths, isValidDateISO, monthLabel, monthRange } = require('../utils/dates');

const router = express.Router();
router.use(requireAuth);

function resolvePeriod(startRaw, endRaw) {
  if (!startRaw && !endRaw) {
    const now = new Date();
    return monthRange(now.getFullYear(), now.getMonth() + 1);
  }
  if (!startRaw || !endRaw) {
    throw new HttpError(422, 'Provide both start and end, or neither');
  }
  if (!isValidDateISO(startRaw) || !isValidDateISO(endRaw)) {
    throw new HttpError(422, 'start and end must be valid YYYY-MM-DD dates');
  }
  if (endRaw < startRaw) {
    throw new HttpError(422, 'end must not be before start');
  }
  return { start: startRaw, end: endRaw };
}

const VALID_TYPES = new Set(['income', 'expense', 'money_return']);

async function totalsPaise(userId, start = null, end = null) {
  const match = { userId };
  if (start || end) {
    match.transactionDate = {};
    if (start) match.transactionDate.$gte = start;
    if (end) match.transactionDate.$lte = end;
  }
  const rows = await Transaction.aggregate([
    { $match: match },
    { $group: { _id: '$type', totalPaise: { $sum: '$amountPaise' } } },
  ]);
  let income = 0;
  let expenses = 0;
  let moneyReturn = 0;
  for (const r of rows) {
    if (r._id === 'income') income = r.totalPaise;
    if (r._id === 'expense') expenses = r.totalPaise;
    if (r._id === 'money_return') moneyReturn = r.totalPaise;
  }
  return { income, expenses, moneyReturn };
}

router.get('/dashboard/summary', async (req, res, next) => {
  try {
    await processDueRecurring(req.user._id);
    const { start, end } = resolvePeriod(req.query.start, req.query.end);

    const [periodTotals, allTotals, recent] = await Promise.all([
      totalsPaise(req.user._id, start, end),
      totalsPaise(req.user._id),
      Transaction.find({ userId: req.user._id })
        .sort({ transactionDate: -1, _id: -1 })
        .limit(5)
        .populate('categoryId', 'name'),
    ]);

    const balancePaise = (req.user.openingBalancePaise || 0) + allTotals.income + allTotals.moneyReturn - allTotals.expenses;
    const netSavingsPaise = periodTotals.income + periodTotals.moneyReturn - periodTotals.expenses;

    res.json({
      period: { start, end },
      balance: fromPaise(balancePaise),
      income: fromPaise(periodTotals.income),
      expenses: fromPaise(periodTotals.expenses),
      money_return: fromPaise(periodTotals.moneyReturn),
      net_savings: fromPaise(netSavingsPaise),
      recent: recent.map((t) => ({
        id: String(t._id),
        category_id: String(t.categoryId._id || t.categoryId),
        category_name: t.categoryId?.name || '',
        amount: fromPaise(t.amountPaise),
        type: t.type,
        transaction_date: t.transactionDate,
        description: t.description || '',
        recurring_id: t.recurringId ? String(t.recurringId) : null,
      })),
    });
  } catch (err) {
    next(err);
  }
});

router.get('/reports/category', async (req, res, next) => {
  try {
    await processDueRecurring(req.user._id);
    const { start, end } = resolvePeriod(req.query.start, req.query.end);
    const txType = req.query.type || 'expense';
    if (!VALID_TYPES.has(txType)) {
      throw new HttpError(422, "type must be 'income', 'expense', or 'money_return'");
    }

    const rows = await Transaction.aggregate([
      {
        $match: {
          userId: req.user._id,
          type: txType,
          transactionDate: { $gte: start, $lte: end },
        },
      },
      {
        $group: {
          _id: '$categoryId',
          totalPaise: { $sum: '$amountPaise' },
        },
      },
      { $sort: { totalPaise: -1 } },
      {
        $lookup: {
          from: 'categories',
          localField: '_id',
          foreignField: '_id',
          as: 'cat',
        },
      },
      { $unwind: '$cat' },
    ]);

    const grandPaise = rows.reduce((sum, r) => sum + r.totalPaise, 0);
    res.json({
      total: fromPaise(grandPaise),
      items: rows.map((r) => ({
        category_id: String(r._id),
        category: r.cat.name,
        total: fromPaise(r.totalPaise),
        percent: grandPaise > 0 ? Number(((r.totalPaise / grandPaise) * 100).toFixed(1)) : 0.0,
      })),
    });
  } catch (err) {
    next(err);
  }
});

router.get('/reports/monthly', async (req, res, next) => {
  try {
    await processDueRecurring(req.user._id);
    const months = Number(req.query.months ?? 6);
    if (!Number.isInteger(months) || months < 1 || months > 24) {
      throw new HttpError(422, 'months must be an integer between 1 and 24');
    }

    let endYear;
    let endMonth;
    if (req.query.end_month) {
      const m = String(req.query.end_month).match(/^(\d{4})-(0[1-9]|1[0-2])$/);
      if (!m) throw new HttpError(422, 'end_month must be YYYY-MM');
      endYear = Number(m[1]);
      endMonth = Number(m[2]);
    } else {
      const now = new Date();
      endYear = now.getFullYear();
      endMonth = now.getMonth() + 1;
    }

    const startMY = addMonths(endYear, endMonth, -(months - 1));
    const first = monthRange(startMY.year, startMY.month).start;
    const last = monthRange(endYear, endMonth).end;

    const rows = await Transaction.aggregate([
      {
        $match: {
          userId: req.user._id,
          transactionDate: { $gte: first, $lte: last },
        },
      },
      {
        $group: {
          _id: {
            ym: { $substrBytes: ['$transactionDate', 0, 7] },
            type: '$type',
          },
          totalPaise: { $sum: '$amountPaise' },
        },
      },
    ]);

    const buckets = new Map();
    let cur = { ...startMY };
    for (let i = 0; i < months; i += 1) {
      const ym = `${cur.year}-${String(cur.month).padStart(2, '0')}`;
      buckets.set(ym, {
        month: ym,
        label: monthLabel(cur.year, cur.month),
        income: 0.0,
        expenses: 0.0,
        money_return: 0.0,
      });
      cur = addMonths(cur.year, cur.month, 1);
    }

    for (const r of rows) {
      const bucket = buckets.get(r._id.ym);
      if (bucket) {
        if (r._id.type === 'income') bucket.income = fromPaise(r.totalPaise);
        else if (r._id.type === 'money_return') bucket.money_return = fromPaise(r.totalPaise);
        else bucket.expenses = fromPaise(r.totalPaise);
      }
    }

    res.json(Array.from(buckets.values()));
  } catch (err) {
    next(err);
  }
});

module.exports = router;
