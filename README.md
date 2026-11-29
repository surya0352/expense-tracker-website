# Khata · Personal Expense Tracker

A full-stack personal expense tracker to record income and expenses, organize categories, manage recurring transactions, set monthly budgets with alerts, and visualize spending. Built with **Node.js**, **Express**, **MongoDB (Mongoose)**, and **HTML/CSS/JavaScript + Chart.js**.

## Quick start

1. Ensure **Node.js 20+** and **MongoDB** (e.g. `mongodb://127.0.0.1:27017`) are running.
2. Install dependencies:
   ```bash
   npm install
   ```
3. Configure environment variables:
   ```bash
   copy .env.example .env
   ```
   Generate and set a strong `JWT_SECRET` in `.env`.
4. Start the server:
   ```bash
   npm start
   ```
   Open **http://localhost:3000** in your browser.

## Run tests

```bash
npm test
```

Tests run against a dedicated MongoDB test database (`khata_expense_tracker_test` by default, or `MONGODB_TEST_URI`) and clean up after themselves.

## Features & API

- **Auth & Security**: `POST /api/auth/register`, `POST /api/auth/login`, `POST /api/auth/logout` (server-side JWT revocation via TTL blocklist), `GET/PUT /api/auth/me`, `POST /api/auth/change-password` (bumps `tokenVersion` to invalidate older tokens), bcrypt password hashing, per-IP rate limiting on auth routes, security headers + CSP, and strict 404 ownership isolation.
- **Categories**: `GET/POST /api/categories`, `PUT /api/categories/:id` (rename), `DELETE /api/categories/:id` (blocked if referenced by transactions, budgets, or recurring rules).
- **Transactions & CSV Export**: `GET/POST /api/transactions`, `GET/PUT/DELETE /api/transactions/:id`, `GET /api/transactions/export/csv` (formula-injection protected). Exact integer-paise arithmetic prevents floating-point drift.
- **Recurring Transactions**: `GET/POST /api/recurring`, `PUT/DELETE /api/recurring/:id` with automatic materialization of due daily, weekly, monthly (month-end clamped), and yearly rules.
- **Budgets & Copy-Forward**: `GET/POST /api/budgets`, `POST /api/budgets/copy-forward`, `PUT/DELETE /api/budgets/:id` with live spent tracking and `ok` / `warning` (>= 80%) / `exceeded` (>= 100%) status.
- **Reports**: `GET /api/dashboard/summary`, `GET /api/reports/category`, `GET /api/reports/monthly`.
