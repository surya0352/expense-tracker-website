const path = require('path');
const express = require('express');
const { CORS_ORIGINS, NODE_ENV } = require('./config');
const { securityHeaders } = require('./middleware/securityHeaders');
const { HttpError } = require('./utils/httpError');

const authRouter = require('./routes/auth');
const categoriesRouter = require('./routes/categories');
const transactionsRouter = require('./routes/transactions');
const budgetsRouter = require('./routes/budgets');
const recurringRouter = require('./routes/recurring');
const reportsRouter = require('./routes/reports');

const app = express();

app.set('trust proxy', 1);
app.disable('x-powered-by');
app.use(securityHeaders);
app.use(express.json({ limit: '100kb' }));

if (CORS_ORIGINS.length > 0) {
  const allowed = new Set(CORS_ORIGINS);
  app.use((req, res, next) => {
    const origin = req.headers.origin;
    if (origin && allowed.has(origin)) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type');
      if (req.method === 'OPTIONS') return res.status(204).end();
    }
    return next();
  });
}

app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok' });
});

app.use('/api/auth', authRouter);
app.use('/api/categories', categoriesRouter);
app.use('/api/transactions', transactionsRouter);
app.use('/api/budgets', budgetsRouter);
app.use('/api/recurring', recurringRouter);
app.use('/api', reportsRouter);

app.use('/api', (_req, res) => {
  res.status(404).json({ detail: 'Not found' });
});

const FRONTEND_DIR = path.resolve(__dirname, '..', 'frontend');
app.use(express.static(FRONTEND_DIR));

app.get('/{*splat}', (_req, res) => {
  res.sendFile(path.join(FRONTEND_DIR, 'index.html'));
});

app.use((err, _req, res, _next) => {
  if (err instanceof HttpError) {
    return res.status(err.status).json({ detail: err.detail });
  }
  if (err && err.type === 'entity.parse.failed') {
    return res.status(400).json({ detail: 'Invalid JSON request body' });
  }
  if (NODE_ENV !== 'test') {
    console.error('[khata] Unhandled error:', err);
  }
  return res.status(500).json({ detail: 'Internal server error' });
});

module.exports = app;
