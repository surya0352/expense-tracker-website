const express = require('express');
const bcrypt = require('bcryptjs');
const User = require('../models/User');
const Category = require('../models/Category');
const RevokedToken = require('../models/RevokedToken');
const { createAccessToken, requireAuth } = require('../middleware/auth');
const { createRateLimiter } = require('../middleware/rateLimit');
const { toPaise, fromPaise } = require('../utils/money');
const { HttpError } = require('../utils/httpError');

const router = express.Router();

const DEFAULT_CATEGORIES = {
  expense: ['Food', 'Transport', 'Shopping', 'Education', 'Entertainment', 'Utilities', 'Health', 'Other'],
  income: ['Salary', 'Pocket money', 'Scholarship', 'Freelance', 'Other'],
  money_return: ['Refund', 'Reimbursement', 'Cashback', 'Loan Return', 'Other'],
};

const authLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 25,
  message: 'Too many authentication attempts. Please wait a few minutes and try again.',
});

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function userOut(user) {
  return {
    id: String(user._id),
    name: user.name,
    email: user.email,
    opening_balance: fromPaise(user.openingBalancePaise),
  };
}

function validatePassword(pw, { min = 1, field = 'password' } = {}) {
  if (typeof pw !== 'string' || pw.length < min) {
    throw new HttpError(422, `${field} must be at least ${min} character${min === 1 ? '' : 's'}`);
  }
  if (Buffer.byteLength(pw, 'utf8') > 72 || pw.length > 72) {
    throw new HttpError(422, `${field} must be at most 72 bytes`);
  }
}

router.post('/register', authLimiter, async (req, res, next) => {
  try {
    const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const password = req.body?.password;

    if (!name || name.length > 100) {
      throw new HttpError(422, 'Name must be between 1 and 100 characters');
    }
    if (!email || email.length > 255 || !EMAIL_RE.test(email)) {
      throw new HttpError(422, 'Please provide a valid email address');
    }
    validatePassword(password, { min: 8, field: 'Password' });

    const exists = await User.exists({ email });
    if (exists) {
      throw new HttpError(409, 'An account with this email already exists');
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const user = await User.create({ name, email, passwordHash });

    const starterDocs = [];
    for (const [type, names] of Object.entries(DEFAULT_CATEGORIES)) {
      for (const catName of names) {
        starterDocs.push({
          userId: user._id,
          name: catName,
          nameLower: catName.toLowerCase(),
          type,
        });
      }
    }
    await Category.insertMany(starterDocs);

    return res.status(201).json({
      access_token: createAccessToken(user),
      token_type: 'bearer',
      user: userOut(user),
    });
  } catch (err) {
    if (err && err.code === 11000) {
      return next(new HttpError(409, 'An account with this email already exists'));
    }
    return next(err);
  }
});

router.post('/login', authLimiter, async (req, res, next) => {
  try {
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const password = req.body?.password;

    if (!email || !EMAIL_RE.test(email)) {
      throw new HttpError(422, 'Please provide a valid email address');
    }
    validatePassword(password, { min: 1, field: 'Password' });

    const user = await User.findOne({ email });
    if (!user) {
      throw new HttpError(401, 'Incorrect email or password');
    }
    const ok = await bcrypt.compare(password, user.passwordHash);
    if (!ok) {
      throw new HttpError(401, 'Incorrect email or password');
    }

    return res.json({
      access_token: createAccessToken(user),
      token_type: 'bearer',
      user: userOut(user),
    });
  } catch (err) {
    return next(err);
  }
});

router.post('/logout', requireAuth, async (req, res, next) => {
  try {
    const { jti, exp } = req.tokenPayload || {};
    if (jti && exp) {
      await RevokedToken.updateOne(
        { jti },
        { $setOnInsert: { jti, expiresAt: new Date(exp * 1000) } },
        { upsert: true }
      );
    }
    return res.json({ detail: 'Logged out' });
  } catch (err) {
    return next(err);
  }
});

router.get('/me', requireAuth, (req, res) => {
  res.json(userOut(req.user));
});

router.put('/me', requireAuth, async (req, res, next) => {
  try {
    if (req.body?.name !== undefined) {
      const name = typeof req.body.name === 'string' ? req.body.name.trim() : '';
      if (!name || name.length > 100) {
        throw new HttpError(422, 'Name must be between 1 and 100 characters');
      }
      req.user.name = name;
    }
    if (req.body?.opening_balance !== undefined) {
      try {
        req.user.openingBalancePaise = toPaise(req.body.opening_balance, {
          allowZero: true,
          allowNegative: true,
          field: 'opening_balance',
        });
      } catch (e) {
        throw new HttpError(422, e.message);
      }
    }
    await req.user.save();
    return res.json(userOut(req.user));
  } catch (err) {
    return next(err);
  }
});

router.post('/change-password', requireAuth, async (req, res, next) => {
  try {
    const currentPassword = req.body?.current_password;
    const newPassword = req.body?.new_password;

    validatePassword(currentPassword, { min: 1, field: 'Current password' });
    validatePassword(newPassword, { min: 8, field: 'New password' });

    const ok = await bcrypt.compare(currentPassword, req.user.passwordHash);
    if (!ok) {
      throw new HttpError(400, 'Current password is incorrect');
    }

    req.user.passwordHash = await bcrypt.hash(newPassword, 10);
    req.user.tokenVersion = (req.user.tokenVersion || 0) + 1;
    await req.user.save();

    return res.json({
      detail: 'Password updated',
      access_token: createAccessToken(req.user),
    });
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
