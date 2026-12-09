process.env.NODE_ENV = 'test';

const { describe, it, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const mongoose = require('mongoose');

const { connectDB, disconnectDB } = require('../src/db');
const app = require('../src/app');
const { advanceDate } = require('../src/utils/dates');

const TEST_URI = process.env.MONGODB_TEST_URI || 'mongodb://127.0.0.1:27017/khata_expense_tracker_test';

let server;
let baseUrl;

async function req(path, { method = 'GET', body, token, headers = {} } = {}) {
  const h = { ...headers };
  if (body !== undefined) h['Content-Type'] = 'application/json';
  if (token) h.Authorization = `Bearer ${token}`;
  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers: h,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let json = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = null;
  }
  return { status: res.status, headers: res.headers, text, json };
}

async function registerUser(email = 'asha@example.com', name = 'Asha', password = 'password123') {
  const r = await req('/api/auth/register', { method: 'POST', body: { name, email, password } });
  assert.equal(r.status, 201, r.text);
  return r.json.access_token;
}

async function getCategoryId(token, name, type) {
  const r = await req(`/api/categories?type=${type}`, { token });
  assert.equal(r.status, 200);
  const found = r.json.find((c) => c.name === name);
  assert.ok(found, `Category ${name} (${type}) not found`);
  return found.id;
}

async function addTx(token, amount, type = 'expense', catName = 'Food', day = '2026-11-10', note = '') {
  const categoryId = await getCategoryId(token, catName, type);
  const r = await req('/api/transactions', {
    method: 'POST',
    token,
    body: { category_id: categoryId, amount, type, transaction_date: day, description: note },
  });
  assert.equal(r.status, 201, r.text);
  return r.json;
}

describe('Khata API & Security Suite', () => {
  before(async () => {
    await connectDB(TEST_URI);
    await mongoose.connection.dropDatabase();
    server = http.createServer(app);
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const addr = server.address();
    baseUrl = `http://127.0.0.1:${addr.port}`;
  });

  beforeEach(async () => {
    const collections = await mongoose.connection.db.collections();
    for (const c of collections) {
      await c.deleteMany({});
    }
  });

  after(async () => {
    await mongoose.connection.dropDatabase();
    await new Promise((resolve) => server.close(resolve));
    await disconnectDB();
  });

  it('registers, logs in case-insensitively, creates starter categories, and revokes tokens on logout', async () => {
    const token = await registerUser();
    const me = await req('/api/auth/me', { token });
    assert.equal(me.status, 200);
    assert.equal(me.json.email, 'asha@example.com');

    const cats = await req('/api/categories', { token });
    const names = new Set(cats.json.map((c) => c.name));
    assert.ok(names.has('Food') && names.has('Transport') && names.has('Salary'));

    const loginRes = await req('/api/auth/login', {
      method: 'POST',
      body: { email: 'ASHA@example.com', password: 'password123' },
    });
    assert.equal(loginRes.status, 200);
    assert.ok(loginRes.json.access_token);

    // Logout must revoke the submitted token server-side
    const logoutRes = await req('/api/auth/logout', { method: 'POST', token });
    assert.equal(logoutRes.status, 200);
    const afterLogout = await req('/api/auth/me', { token });
    assert.equal(afterLogout.status, 401);

    // Login token still works until password change
    const stillOk = await req('/api/auth/me', { token: loginRes.json.access_token });
    assert.equal(stillOk.status, 200);
  });

  it('invalidates older tokens when password is changed and returns a fresh working token', async () => {
    const token1 = await registerUser();
    const login2 = await req('/api/auth/login', {
      method: 'POST',
      body: { email: 'asha@example.com', password: 'password123' },
    });
    const token2 = login2.json.access_token;

    const cp = await req('/api/auth/change-password', {
      method: 'POST',
      token: token1,
      body: { current_password: 'password123', new_password: 'newpassword123' },
    });
    assert.equal(cp.status, 200);
    assert.ok(cp.json.access_token);

    assert.equal((await req('/api/auth/me', { token: token1 })).status, 401);
    assert.equal((await req('/api/auth/me', { token: token2 })).status, 401);
    assert.equal((await req('/api/auth/me', { token: cp.json.access_token })).status, 200);
  });

  it('rejects duplicate email, wrong password, short password, and unauthenticated access', async () => {
    await registerUser();
    const dup = await req('/api/auth/register', {
      method: 'POST',
      body: { name: 'X', email: 'asha@example.com', password: 'password123' },
    });
    assert.equal(dup.status, 409);

    const badLogin = await req('/api/auth/login', {
      method: 'POST',
      body: { email: 'asha@example.com', password: 'wrong-password' },
    });
    assert.equal(badLogin.status, 401);

    const shortPw = await req('/api/auth/register', {
      method: 'POST',
      body: { name: 'X', email: 'x@example.com', password: 'short' },
    });
    assert.equal(shortPw.status, 422);

    for (const p of ['/api/transactions', '/api/budgets', '/api/categories', '/api/recurring', '/api/dashboard/summary']) {
      assert.equal((await req(p)).status, 401);
    }
    assert.equal((await req('/api/auth/me', { token: 'not-a-real-token' })).status, 401);
  });

  it('supports transaction CRUD, validation, exact money math, and dashboard reports', async () => {
    const token = await registerUser();
    await req('/api/auth/me', { method: 'PUT', token, body: { opening_balance: 1000 } });

    const tx = await addTx(token, 250.5, 'expense', 'Food', '2026-11-10', 'Lunch');
    assert.equal(tx.category_name, 'Food');
    assert.equal(tx.amount, 250.5);

    // Exact decimal math: 0.10 + 0.20 = 0.30 without float drift
    await addTx(token, 0.1, 'expense', 'Food', '2026-11-10', 'A');
    await addTx(token, 0.2, 'expense', 'Food', '2026-11-10', 'B');

    const upd = await req(`/api/transactions/${tx.id}`, {
      method: 'PUT',
      token,
      body: { category_id: tx.category_id, amount: 300, type: 'expense', transaction_date: '2026-11-11', description: 'Dinner' },
    });
    assert.equal(upd.status, 200);
    assert.equal(upd.json.amount, 300);
    assert.equal(upd.json.description, 'Dinner');

    // Validation checks
    const foodId = await getCategoryId(token, 'Food', 'expense');
    const salaryId = await getCategoryId(token, 'Salary', 'income');
    assert.equal((await req('/api/transactions', {
      method: 'POST', token, body: { category_id: foodId, amount: 0, type: 'expense', transaction_date: '2026-11-10' },
    })).status, 422);
    assert.equal((await req('/api/transactions', {
      method: 'POST', token, body: { category_id: foodId, amount: 1.999, type: 'expense', transaction_date: '2026-11-10' },
    })).status, 422);
    assert.equal((await req('/api/transactions', {
      method: 'POST', token, body: { category_id: foodId, amount: 10, type: 'expense', transaction_date: '2026-02-30' },
    })).status, 422);
    assert.equal((await req('/api/transactions', {
      method: 'POST', token, body: { category_id: salaryId, amount: 10, type: 'expense', transaction_date: '2026-11-10' },
    })).status, 400);

    await addTx(token, 5000, 'income', 'Salary', '2026-11-01');
    await addTx(token, 200, 'expense', 'Transport', '2026-10-20');

    const sum = await req('/api/dashboard/summary?start=2026-11-01&end=2026-11-30', { token });
    assert.equal(sum.status, 200);
    assert.equal(sum.json.income, 5000);
    assert.equal(sum.json.expenses, 300.3);
    assert.equal(sum.json.net_savings, 4699.7);
    assert.equal(sum.json.balance, 5499.7);

    const catRep = await req('/api/reports/category?start=2026-11-01&end=2026-11-30', { token });
    assert.equal(catRep.status, 200);
    assert.equal(catRep.json.total, 300.3);
    assert.equal(catRep.json.items[0].category, 'Food');

    const monthly = await req('/api/reports/monthly?months=3&end_month=2026-11', { token });
    assert.deepEqual(monthly.json.map((m) => m.month), ['2026-09', '2026-10', '2026-11']);
    assert.equal(monthly.json[1].expenses, 200);
    assert.equal(monthly.json[2].income, 5000);

    // Delete works
    assert.equal((await req(`/api/transactions/${tx.id}`, { method: 'DELETE', token })).status, 204);
    assert.equal((await req(`/api/transactions/${tx.id}`, { token })).status, 404);
  });

  it('filters, paginates, escapes regex search characters, and blocks CSV formula injection', async () => {
    const token = await registerUser();
    for (let i = 0; i < 5; i += 1) {
      await addTx(token, 10 + i, 'expense', 'Food', `2026-11-0${i + 1}`, `tea ${i}`);
    }
    await addTx(token, 99, 'income', 'Salary', '2026-11-09', '=HYPERLINK("http://evil.example")');
    await addTx(token, 50, 'expense', 'Food', '2026-11-08', '+cmd');

    const page = await req('/api/transactions?page=1&page_size=2', { token });
    assert.equal(page.json.total, 7);
    assert.equal(page.json.items.length, 2);
    assert.equal(page.json.items[0].transaction_date, '2026-11-09');

    assert.equal((await req('/api/transactions?type=income', { token })).json.total, 1);
    assert.equal((await req('/api/transactions?q=tea%203', { token })).json.total, 1);
    assert.equal((await req('/api/transactions?q=%25', { token })).json.total, 0);
    assert.equal((await req('/api/transactions?q=.*', { token })).json.total, 0);

    const csv = await req('/api/transactions/export/csv', { token });
    assert.equal(csv.status, 200);
    assert.ok(csv.headers.get('content-type').startsWith('text/csv'));
    assert.ok(csv.text.includes("'=HYPERLINK"));
    assert.ok(csv.text.includes("'+cmd"));
  });

  it('enforces strict user data isolation returning 404 on other users records', async () => {
    const alice = await registerUser('alice@example.com', 'Alice');
    const bob = await registerUser('bob@example.com', 'Bob');
    const tx = await addTx(alice, 500);

    assert.equal((await req('/api/transactions', { token: bob })).json.total, 0);
    assert.equal((await req(`/api/transactions/${tx.id}`, { token: bob })).status, 404);
    assert.equal((await req(`/api/transactions/${tx.id}`, { method: 'DELETE', token: bob })).status, 404);
    assert.equal((await req('/api/transactions/not-an-object-id', { token: bob })).status, 404);
    assert.equal((await req(`/api/transactions/${tx.id}`, {
      method: 'PUT',
      token: bob,
      body: { category_id: tx.category_id, amount: 1, type: 'expense', transaction_date: '2026-11-10' },
    })).status, 404);
    assert.equal((await req('/api/transactions', {
      method: 'POST',
      token: bob,
      body: { category_id: tx.category_id, amount: 1, type: 'expense', transaction_date: '2026-11-10' },
    })).status, 404);
  });

  it('supports category rename and blocks deleting categories in use', async () => {
    const token = await registerUser();
    const tx = await addTx(token, 50);
    assert.equal((await req(`/api/categories/${tx.category_id}`, { method: 'DELETE', token })).status, 409);

    const created = await req('/api/categories', { method: 'POST', token, body: { name: 'Gym', type: 'expense' } });
    assert.equal(created.status, 201);
    assert.equal((await req('/api/categories', { method: 'POST', token, body: { name: 'gym', type: 'expense' } })).status, 409);

    const renamed = await req(`/api/categories/${created.json.id}`, {
      method: 'PUT',
      token,
      body: { name: 'Fitness' },
    });
    assert.equal(renamed.status, 200);
    assert.equal(renamed.json.name, 'Fitness');

    assert.equal((await req(`/api/categories/${created.json.id}`, { method: 'DELETE', token })).status, 204);
  });

  it('supports budgets status progression and copy-forward from previous month', async () => {
    const token = await registerUser();
    const food = await getCategoryId(token, 'Food', 'expense');
    const transport = await getCategoryId(token, 'Transport', 'expense');

    const b1 = await req('/api/budgets', {
      method: 'POST',
      token,
      body: { category_id: food, limit_amount: 1000, month: 10, year: 2026 },
    });
    assert.equal(b1.status, 201);
    assert.equal(b1.json.status, 'ok');

    await req('/api/budgets', {
      method: 'POST',
      token,
      body: { category_id: transport, limit_amount: 500, month: 10, year: 2026 },
    });

    // Pre-create Food in Nov 2026 with different limit so copy-forward skips it
    await req('/api/budgets', {
      method: 'POST',
      token,
      body: { category_id: food, limit_amount: 1200, month: 11, year: 2026 },
    });

    const copy = await req('/api/budgets/copy-forward', {
      method: 'POST',
      token,
      body: { month: 11, year: 2026 },
    });
    assert.equal(copy.status, 200);
    assert.equal(copy.json.copied, 1);
    assert.equal(copy.json.skipped, 1);
    assert.equal(copy.json.budgets.length, 2);
    const novFood = copy.json.budgets.find((b) => b.category_name === 'Food');
    assert.equal(novFood.limit_amount, 1200);

    await addTx(token, 1000, 'expense', 'Food', '2026-11-10'); // 83.3% -> warning
    let novList = (await req('/api/budgets?month=11&year=2026', { token })).json;
    assert.equal(novList.find((b) => b.category_name === 'Food').status, 'warning');

    await addTx(token, 250, 'expense', 'Food', '2026-11-12'); // >100% -> exceeded
    novList = (await req('/api/budgets?month=11&year=2026', { token })).json;
    assert.equal(novList.find((b) => b.category_name === 'Food').status, 'exceeded');
  });

  it('supports recurring transactions materialization, pause/resume, and month-end date clamping', async () => {
    assert.equal(advanceDate('2026-01-31', 'monthly', 31), '2026-02-28');
    assert.equal(advanceDate('2026-02-28', 'monthly', 31), '2026-03-31');
    assert.equal(advanceDate('2024-02-29', 'yearly', 29), '2025-02-28');

    const token = await registerUser();
    const utilities = await getCategoryId(token, 'Utilities', 'expense');
    const today = new Date();
    const pad = (n) => String(n).padStart(2, '0');
    const yesterdayDate = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 1);
    const yesterday = `${yesterdayDate.getFullYear()}-${pad(yesterdayDate.getMonth() + 1)}-${pad(yesterdayDate.getDate())}`;

    const created = await req('/api/recurring', {
      method: 'POST',
      token,
      body: {
        category_id: utilities,
        amount: 100,
        type: 'expense',
        frequency: 'daily',
        start_date: yesterday,
        description: 'Daily coffee',
      },
    });
    assert.equal(created.status, 201);
    assert.equal(created.json.active, true);
    assert.equal(created.json.last_run_date <= `${today.getFullYear()}-${pad(today.getMonth() + 1)}-${pad(today.getDate())}`, true);

    const txList = await req('/api/transactions', { token });
    assert.equal(txList.json.total, 2); // yesterday + today materialized
    assert.ok(txList.json.items.every((t) => t.recurring_id === created.json.id));

    // Pause rule
    const paused = await req(`/api/recurring/${created.json.id}`, {
      method: 'PUT',
      token,
      body: { active: false },
    });
    assert.equal(paused.status, 200);
    assert.equal(paused.json.active, false);

    // Delete rule keeps existing materialized transactions
    assert.equal((await req(`/api/recurring/${created.json.id}`, { method: 'DELETE', token })).status, 204);
    assert.equal((await req('/api/transactions', { token })).json.total, 2);
  });

  it('sends security headers and enforces auth rate limiting', async () => {
    const health = await req('/api/health');
    assert.equal(health.status, 200);
    assert.equal(health.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(health.headers.get('x-frame-options'), 'DENY');
    assert.ok(health.headers.get('content-security-policy'));

    let got429 = false;
    for (let i = 0; i < 30; i += 1) {
      const r = await req('/api/auth/login', {
        method: 'POST',
        headers: { 'x-enable-rate-limit': '1' },
        body: { email: 'nobody@example.com', password: 'wrong' },
      });
      if (r.status === 429) {
        got429 = true;
        break;
      }
    }
    assert.equal(got429, true);
  });

  it('supports money_return categories, transactions, filters, and balance calculations', async () => {
    const token = await registerUser();
    const retCats = await req('/api/categories?type=money_return', { token });
    assert.equal(retCats.status, 200);
    assert.ok(retCats.json.some((c) => c.name === 'Refund'));

    await addTx(token, 1000, 'income', 'Salary', '2026-11-01');
    await addTx(token, 400, 'expense', 'Food', '2026-11-02');
    const retTx = await addTx(token, 150, 'money_return', 'Refund', '2026-11-03', 'Order refund');
    assert.equal(retTx.type, 'money_return');

    const foodId = await getCategoryId(token, 'Food', 'expense');
    assert.equal((await req('/api/transactions', {
      method: 'POST',
      token,
      body: { category_id: foodId, amount: 50, type: 'money_return', transaction_date: '2026-11-03' },
    })).status, 400);

    const filtered = await req('/api/transactions?type=money_return', { token });
    assert.equal(filtered.status, 200);
    assert.equal(filtered.json.total, 1);
    assert.equal(filtered.json.items[0].amount, 150);

    const sum = await req('/api/dashboard/summary?start=2026-11-01&end=2026-11-30', { token });
    assert.equal(sum.status, 200);
    assert.equal(sum.json.income, 1000);
    assert.equal(sum.json.expenses, 400);
    assert.equal(sum.json.money_return, 150);
    assert.equal(sum.json.net_savings, 750);
    assert.equal(sum.json.balance, 750);

    const monthly = await req('/api/reports/monthly?months=1&end_month=2026-11', { token });
    assert.equal(monthly.status, 200);
    assert.equal(monthly.json[0].money_return, 150);
  });

  it('supports overall "All" monthly budget across all expense categories', async () => {
    const token = await registerUser();
    const created = await req('/api/budgets', {
      method: 'POST',
      token,
      body: { category_id: 'all', limit_amount: 1000, month: 11, year: 2026 },
    });
    assert.equal(created.status, 201);
    assert.equal(created.json.category_id, null);
    assert.equal(created.json.category_name, 'All');

    // Duplicate "All" budget for the same month is rejected
    assert.equal((await req('/api/budgets', {
      method: 'POST',
      token,
      body: { category_id: null, limit_amount: 2000, month: 11, year: 2026 },
    })).status, 409);

    await addTx(token, 500, 'expense', 'Food', '2026-11-05');
    await addTx(token, 350, 'expense', 'Transport', '2026-11-06');
    await addTx(token, 2000, 'income', 'Salary', '2026-11-01'); // income ignored in expense budget

    const list = await req('/api/budgets?month=11&year=2026', { token });
    assert.equal(list.status, 200);
    assert.equal(list.json[0].spent, 850);
    assert.equal(list.json[0].percent, 85);
    assert.equal(list.json[0].status, 'warning');

    const updated = await req(`/api/budgets/${created.json.id}`, {
      method: 'PUT',
      token,
      body: { limit_amount: 2000 },
    });
    assert.equal(updated.status, 200);
    assert.equal(updated.json.status, 'ok');

    const copied = await req('/api/budgets/copy-forward', {
      method: 'POST',
      token,
      body: { month: 12, year: 2026 },
    });
    assert.equal(copied.status, 200);
    assert.equal(copied.json.copied, 1);
    assert.equal(copied.json.budgets[0].category_name, 'All');
  });
});
