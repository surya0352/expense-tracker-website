const crypto = require('crypto');
require('dotenv').config({ quiet: true });

const NODE_ENV = process.env.NODE_ENV || 'development';
const PORT = Number(process.env.PORT) || 3000;
const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/khata_expense_tracker';
const ACCESS_TOKEN_EXPIRE_MINUTES = Math.max(1, Number(process.env.ACCESS_TOKEN_EXPIRE_MINUTES) || 720);

const INSECURE_DEFAULTS = new Set(['', 'change-me', 'change-me-in-production', 'dev-only-change-me', 'secretkey']);
let JWT_SECRET = (process.env.JWT_SECRET || '').trim();

if (INSECURE_DEFAULTS.has(JWT_SECRET)) {
  if (NODE_ENV === 'production') {
    throw new Error('JWT_SECRET must be set to a strong, non-default secret in production.');
  }
  if (!JWT_SECRET) {
    // Ephemeral dev fallback per process if completely unset, or deterministic in test
    JWT_SECRET = NODE_ENV === 'test'
      ? 'khata-test-secret-do-not-use-in-production'
      : crypto.randomBytes(48).toString('base64url');
  }
  if (NODE_ENV !== 'test') {
    console.warn('[khata] Warning: Using a development JWT_SECRET. Set a persistent strong JWT_SECRET in .env.');
  }
}

const CORS_ORIGINS = (process.env.CORS_ORIGINS || '')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);

module.exports = {
  NODE_ENV,
  PORT,
  MONGODB_URI,
  JWT_SECRET,
  ACCESS_TOKEN_EXPIRE_MINUTES,
  CORS_ORIGINS,
};
