const express = require('express');
const Category = require('../models/Category');
const Transaction = require('../models/Transaction');
const Budget = require('../models/Budget');
const RecurringTransaction = require('../models/RecurringTransaction');
const { requireAuth } = require('../middleware/auth');
const { getOwned } = require('../utils/ownership');
const { HttpError } = require('../utils/httpError');

const router = express.Router();
router.use(requireAuth);

function catOut(c) {
  return { id: String(c._id), name: c.name, type: c.type };
}

function validateName(raw) {
  const name = typeof raw === 'string' ? raw.trim() : '';
  if (!name || name.length > 50) {
    throw new HttpError(422, 'Category name must be between 1 and 50 characters');
  }
  return name;
}

router.get('/', async (req, res, next) => {
  try {
    const query = { userId: req.user._id };
    if (req.query.type !== undefined && req.query.type !== '') {
      if (req.query.type !== 'income' && req.query.type !== 'expense') {
        throw new HttpError(422, "type must be 'income' or 'expense'");
      }
      query.type = req.query.type;
    }
    const cats = await Category.find(query).sort({ type: 1, name: 1 });
    res.json(cats.map(catOut));
  } catch (err) {
    next(err);
  }
});

router.post('/', async (req, res, next) => {
  try {
    const name = validateName(req.body?.name);
    const type = req.body?.type;
    if (type !== 'income' && type !== 'expense') {
      throw new HttpError(422, "type must be 'income' or 'expense'");
    }
    const nameLower = name.toLowerCase();
    const dup = await Category.exists({ userId: req.user._id, nameLower, type });
    if (dup) {
      throw new HttpError(409, `You already have a ${type} category named '${name}'`);
    }
    const cat = await Category.create({ userId: req.user._id, name, nameLower, type });
    res.status(201).json(catOut(cat));
  } catch (err) {
    if (err && err.code === 11000) {
      return next(new HttpError(409, 'Category already exists'));
    }
    next(err);
  }
});

router.put('/:id', async (req, res, next) => {
  try {
    const cat = await getOwned(Category, req.params.id, req.user._id, 'Category');
    const name = validateName(req.body?.name);
    const nameLower = name.toLowerCase();
    const dup = await Category.exists({
      userId: req.user._id,
      nameLower,
      type: cat.type,
      _id: { $ne: cat._id },
    });
    if (dup) {
      throw new HttpError(409, `You already have a ${cat.type} category named '${name}'`);
    }
    cat.name = name;
    cat.nameLower = nameLower;
    await cat.save();
    res.json(catOut(cat));
  } catch (err) {
    if (err && err.code === 11000) {
      return next(new HttpError(409, 'Category already exists'));
    }
    next(err);
  }
});

router.delete('/:id', async (req, res, next) => {
  try {
    const cat = await getOwned(Category, req.params.id, req.user._id, 'Category');
    const [txUsed, budgetUsed, recUsed] = await Promise.all([
      Transaction.exists({ userId: req.user._id, categoryId: cat._id }),
      Budget.exists({ userId: req.user._id, categoryId: cat._id }),
      RecurringTransaction.exists({ userId: req.user._id, categoryId: cat._id }),
    ]);
    if (txUsed || budgetUsed || recUsed) {
      throw new HttpError(409, 'This category is used by transactions, budgets, or recurring rules. Reassign or delete them first.');
    }
    await cat.deleteOne();
    res.status(204).end();
  } catch (err) {
    next(err);
  }
});

module.exports = router;
