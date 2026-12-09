const express = require('express');
const Budget = require('../models/Budget');
const Category = require('../models/Category');
const Transaction = require('../models/Transaction');
const { requireAuth } = require('../middleware/auth');
const { processDueRecurring } = require('../services/recurring');
const { getOwned } = require('../utils/ownership');
const { HttpError } = require('../utils/httpError');
const { toPaise, fromPaise } = require('../utils/money');
const { addMonths, monthRange } = require('../utils/dates');

const router = express.Router();
router.use(requireAuth);

const WARNING_AT = 80.0;
const EXCEEDED_AT = 100.0;

function statusFor(percent) {
  if (percent >= EXCEEDED_AT) return 'exceeded';
  return percent >= WARNING_AT ? 'warning' : 'ok';
}

async function spentByCategory(userId, year, month) {
  const { start, end } = monthRange(year, month);
  const rows = await Transaction.aggregate([
    {
      $match: {
        userId,
        type: 'expense',
        transactionDate: { $gte: start, $lte: end },
      },
    },
    {
      $group: {
        _id: '$categoryId',
        totalPaise: { $sum: '$amountPaise' },
      },
    },
  ]);
  const map = new Map();
  for (const r of rows) {
    map.set(String(r._id), r.totalPaise);
  }
  return map;
}

function totalSpentPaise(spentMap) {
  let sum = 0;
  for (const val of spentMap.values()) sum += val;
  return sum;
}

function spentForBudget(b, spentMap) {
  if (!b.categoryId) return totalSpentPaise(spentMap);
  return spentMap.get(String(b.categoryId._id || b.categoryId)) || 0;
}

function budgetOut(b, spentPaise, catName) {
  const limitPaise = b.limitPaise;
  const percent = limitPaise > 0 ? Number(((spentPaise / limitPaise) * 100).toFixed(1)) : 0.0;
  const isAll = !b.categoryId;
  return {
    id: String(b._id),
    category_id: isAll ? null : String(b.categoryId._id || b.categoryId),
    category_name: isAll ? 'All' : (catName ?? b.categoryId?.name ?? ''),
    month: b.month,
    year: b.year,
    limit_amount: fromPaise(limitPaise),
    spent: fromPaise(spentPaise),
    percent,
    status: statusFor(percent),
  };
}

function parseMonthYear(mRaw, yRaw, defaultNow = new Date()) {
  const month = mRaw !== undefined && mRaw !== '' ? Number(mRaw) : defaultNow.getMonth() + 1;
  const year = yRaw !== undefined && yRaw !== '' ? Number(yRaw) : defaultNow.getFullYear();
  if (!Number.isInteger(month) || month < 1 || month > 12) {
    throw new HttpError(422, 'month must be an integer between 1 and 12');
  }
  if (!Number.isInteger(year) || year < 2000 || year > 2100) {
    throw new HttpError(422, 'year must be an integer between 2000 and 2100');
  }
  return { month, year };
}

router.get('/', async (req, res, next) => {
  try {
    await processDueRecurring(req.user._id);
    const { month, year } = parseMonthYear(req.query.month, req.query.year);
    const [budgets, spentMap] = await Promise.all([
      Budget.find({ userId: req.user._id, month, year }).sort({ _id: 1 }).populate('categoryId', 'name'),
      spentByCategory(req.user._id, year, month),
    ]);
    res.json(budgets.map((b) => budgetOut(b, spentForBudget(b, spentMap))));
  } catch (err) {
    next(err);
  }
});

router.post('/', async (req, res, next) => {
  try {
    const rawCat = req.body?.category_id;
    const isAll = rawCat === null || rawCat === undefined || rawCat === '' || rawCat === 'all';
    const cat = isAll ? null : await getOwned(Category, rawCat, req.user._id, 'Category');
    if (cat && cat.type !== 'expense') {
      throw new HttpError(400, 'Budgets can only be set for expense categories');
    }
    const month = Number(req.body?.month);
    const year = Number(req.body?.year);
    if (!Number.isInteger(month) || month < 1 || month > 12) {
      throw new HttpError(422, 'month must be an integer between 1 and 12');
    }
    if (!Number.isInteger(year) || year < 2000 || year > 2100) {
      throw new HttpError(422, 'year must be an integer between 2000 and 2100');
    }
    let limitPaise;
    try {
      limitPaise = toPaise(req.body?.limit_amount, { field: 'limit_amount' });
    } catch (e) {
      throw new HttpError(422, e.message);
    }

    const categoryObjectId = cat ? cat._id : null;
    const label = cat ? cat.name : 'All';
    const dup = await Budget.exists({ userId: req.user._id, categoryId: categoryObjectId, month, year });
    if (dup) {
      throw new HttpError(409, `A budget for ${label} already exists for that month`);
    }

    const budget = await Budget.create({
      userId: req.user._id,
      categoryId: categoryObjectId,
      limitPaise,
      month,
      year,
    });
    const spentMap = await spentByCategory(req.user._id, year, month);
    res.status(201).json(budgetOut(budget, spentForBudget(budget, spentMap), label));
  } catch (err) {
    if (err && err.code === 11000) {
      return next(new HttpError(409, 'A budget for this category already exists for that month'));
    }
    next(err);
  }
});

/**
 * Copy budgets from the previous calendar month into (target_month, target_year)
 * without overwriting categories that already have a budget in the target month.
 */
router.post('/copy-forward', async (req, res, next) => {
  try {
    await processDueRecurring(req.user._id);
    const { month: targetMonth, year: targetYear } = parseMonthYear(req.body?.month, req.body?.year);
    const prev = addMonths(targetYear, targetMonth, -1);

    const [prevBudgets, existingBudgets] = await Promise.all([
      Budget.find({ userId: req.user._id, month: prev.month, year: prev.year }).sort({ _id: 1 }),
      Budget.find({ userId: req.user._id, month: targetMonth, year: targetYear }),
    ]);

    if (prevBudgets.length === 0) {
      return res.json({ copied: 0, skipped: 0, budgets: [] });
    }

    const existingCatIds = new Set(existingBudgets.map((b) => String(b.categoryId)));
    const toInsert = [];
    let skipped = 0;

    for (const b of prevBudgets) {
      if (existingCatIds.has(String(b.categoryId))) {
        skipped += 1;
      } else {
        toInsert.push({
          userId: req.user._id,
          categoryId: b.categoryId,
          limitPaise: b.limitPaise,
          month: targetMonth,
          year: targetYear,
        });
      }
    }

    if (toInsert.length > 0) {
      await Budget.insertMany(toInsert);
    }

    const [allTarget, spentMap] = await Promise.all([
      Budget.find({ userId: req.user._id, month: targetMonth, year: targetYear })
        .sort({ _id: 1 })
        .populate('categoryId', 'name'),
      spentByCategory(req.user._id, targetYear, targetMonth),
    ]);

    return res.json({
      copied: toInsert.length,
      skipped,
      budgets: allTarget.map((b) => budgetOut(b, spentForBudget(b, spentMap))),
    });
  } catch (err) {
    next(err);
  }
});

router.put('/:id', async (req, res, next) => {
  try {
    const budget = await getOwned(Budget, req.params.id, req.user._id, 'Budget');
    let limitPaise;
    try {
      limitPaise = toPaise(req.body?.limit_amount, { field: 'limit_amount' });
    } catch (e) {
      throw new HttpError(422, e.message);
    }
    budget.limitPaise = limitPaise;
    await budget.save();
    if (budget.categoryId) await budget.populate('categoryId', 'name');
    const spentMap = await spentByCategory(req.user._id, budget.year, budget.month);
    res.json(budgetOut(budget, spentForBudget(budget, spentMap)));
  } catch (err) {
    next(err);
  }
});

router.delete('/:id', async (req, res, next) => {
  try {
    const budget = await getOwned(Budget, req.params.id, req.user._id, 'Budget');
    await budget.deleteOne();
    res.status(204).end();
  } catch (err) {
    next(err);
  }
});

module.exports = router;
