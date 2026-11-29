# 💰 Khata — Personal Expense Tracker

A simple, responsive, and user-friendly full-stack web application to manage personal finances by tracking income, expenses, recurring transactions, savings, and monthly budgets.

## 📌 About the Project

**Khata (Personal Expense Tracker)** is a full-stack web application designed to help users monitor and manage their daily financial activities.

Users can record their income and expenses, organize transactions into custom categories, automate recurring bills and income, set monthly budgets with alerts, export filtered CSV reports, and analyze spending habits through interactive charts and financial summaries.

The main goal of this project is to make personal financial management easier, more organized, and more accurate.

## ✨ Features

- **User Authentication:** Split-card registration and login with bcrypt password hashing, JWT bearer auth, server-side token revocation on logout, and session invalidation on password change.
- **Dashboard:** View Cash Balance, Monthly Income, Monthly Spending, Net Savings & Savings Rate, interactive charts, budget summaries, and recent transactions in one place.
- **Income & Expense Management:** Add, edit, delete, search, and filter transactions by type, category, date range, and note text, with pagination.
- **Recurring Transactions:** Automate daily, weekly, monthly (with month-end date clamping), and yearly income/expense rules with pause, resume, edit, and delete support.
- **Category Management:** Starter income and expense categories created on sign-up, plus adding, renaming, and deleting unused categories in Settings.
- **Spending Overview & Analytics:** Monthly Income vs Expenses bar chart (last 6 months) and interactive Spend by Category doughnut chart with ranked breakdown.
- **Budget Management:** Set monthly spending limits per expense category, track live progress (`Safe`, `Near Limit` at 80%+, `Over Budget` at 100%+), jump to category transactions, and copy budgets forward from the previous month.
- **CSV Export:** Download filtered transaction history as CSV with spreadsheet formula-injection protection.
- **Responsive & Accessible Design:** Works across desktop, tablet, and mobile screens (sidebar on desktop, sticky bottom navigation + card-style tables on mobile), with keyboard focus management and ARIA support.

## 🖥️ Dashboard Preview

The dashboard provides a quick overview of:

- Cash Balance (Opening balance + all income − all expenses)
- Monthly Income
- Monthly Spending & Percentage of Income Spent
- Net Savings & Savings Rate
- Monthly Income vs Expenses (6-Month Comparison)
- Interactive Spend by Category Breakdown
- Budget Summary Cards
- Recent Transactions

## 🛠️ Tech Stack

### Frontend
- HTML5
- CSS3 (responsive layout with CSS Grid & Flexbox)
- Vanilla JavaScript (ES Modules SPA)
- Chart.js

### Backend
- Node.js
- Express.js (v5)

### Database
- MongoDB with Mongoose

### Authentication & Security
- `bcryptjs` — Password hashing
- `jsonwebtoken` — JWT-based authentication (`HS256` with `jti` & `tokenVersion`)
- `dotenv` — Environment variable management
- Server-side `RevokedToken` TTL blocklist & per-IP auth rate limiting
- Security headers (`CSP`, `X-Frame-Options`, `X-Content-Type-Options`, `Referrer-Policy`)

### Testing & Development Tools
- Node.js built-in test runner (`node --test`)
- Visual Studio Code
- Git & GitHub

## 📂 Project Structure

```text
expense-tracker-website/
│
├── frontend/
│   ├── index.html
│   ├── assets/
│   │   ├── bg-img.jpeg
│   │   └── wallet.png
│   ├── css/
│   │   └── style.css
│   └── js/
│       ├── api.js
│       ├── auth.js
│       ├── budgets.js
│       ├── config.js
│       ├── dashboard.js
│       ├── main.js
│       ├── recurring.js
│       ├── settings.js
│       ├── state.js
│       ├── transactions.js
│       └── util.js
│
├── src/
│   ├── app.js
│   ├── config.js
│   ├── db.js
│   ├── middleware/
│   │   ├── auth.js
│   │   ├── rateLimit.js
│   │   └── securityHeaders.js
│   ├── models/
│   │   ├── Budget.js
│   │   ├── Category.js
│   │   ├── RecurringTransaction.js
│   │   ├── RevokedToken.js
│   │   ├── Transaction.js
│   │   └── User.js
│   ├── routes/
│   │   ├── auth.js
│   │   ├── budgets.js
│   │   ├── categories.js
│   │   ├── recurring.js
│   │   ├── reports.js
│   │   └── transactions.js
│   ├── services/
│   │   └── recurring.js
│   └── utils/
│       ├── dates.js
│       ├── httpError.js
│       ├── money.js
│       └── ownership.js
│
├── tests/
│   └── api.test.js
│
├── .env.example
├── .gitignore
├── package.json
├── server.js
└── README.md
```

## ⚙️ Installation and Setup

### 1. Clone the Repository

```bash
git clone https://github.com/surya0352/expense-tracker-website.git
```

### 2. Navigate to the Project

```bash
cd expense-tracker-website
```

### 3. Install Dependencies

```bash
npm install
```

### 4. Configure Environment Variables

Copy `.env.example` to `.env` in the project root:

```bash
copy .env.example .env
```

Update `.env` with your configuration:

```env
PORT=3000
MONGODB_URI=mongodb://127.0.0.1:27017/khata_expense_tracker
JWT_SECRET=your_strong_secret_key
ACCESS_TOKEN_EXPIRE_MINUTES=720
```

You can generate a strong `JWT_SECRET` with:

```bash
node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"
```

### 5. Start MongoDB

Ensure your local MongoDB server is running on `127.0.0.1:27017` (or set `MONGODB_URI` to your MongoDB Atlas connection string).

### 6. Start the Application (Backend + Frontend)

```bash
npm start
```

Or with auto-reload during development:

```bash
npm run dev
```

Open **http://localhost:3000** in your browser (Express serves both the API and the frontend).

### 7. Run Automated Tests

```bash
npm test
```

## 🔐 Security

- Passwords are hashed using `bcryptjs` before storage (up to 72 bytes enforced).
- JWT bearer tokens authenticate all protected API routes.
- Logging out revokes the active token server-side via a MongoDB TTL blocklist (`RevokedToken`).
- Changing your password increments `tokenVersion`, immediately invalidating older tokens.
- Per-IP sliding-window rate limiting protects `/api/auth/login` and `/api/auth/register`.
- Strict ownership checks scope every query to `req.user._id` and return `404` for unauthorized resource IDs.
- Monetary values are stored and aggregated in integer paise (`amountPaise`, `limitPaise`, `openingBalancePaise`) to avoid floating-point inaccuracies.
- CSV exports sanitize cell prefixes (`=`, `+`, `-`, `@`, `\t`, `\r`) to block formula injection, and all dynamic UI strings are HTML-escaped.

## 🚀 Future Enhancements

- AI-based spending analysis and personalized financial suggestions.
- Monthly and yearly downloadable PDF reports.
- Receipt scanning using OCR.
- Dark mode theme toggle.
- Multi-currency wallet support.

## 🎯 Project Objectives

- Improve personal financial awareness.
- Simplify daily income, expense, and recurring bill tracking.
- Encourage better monthly budgeting habits.
- Provide clear, interactive visual insights into spending patterns.
- Apply practical full-stack web development and security best practices.

## 👨‍💻 Contributors

Developed as a Full Stack Web Development project.

**Project:** Khata — Personal Expense Tracker

## 📄 License

This project is developed for educational purposes (`ISC`).
