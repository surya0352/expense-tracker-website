# 💰 Expense Tracker Website https://expense-tracker-website-5whx.onrender.com

A full-stack web application to manage personal finances by tracking income, expenses, budgets, and recurring transactions through a simple and interactive dashboard.

## 📌 About the Project

The **Expense Tracker Website** is a personal finance management application designed to help users monitor their financial activities and develop better spending habits.

The application allows users to securely create an account, manage income and expenses, organize transactions into categories, set budgets, and analyze their spending patterns.

It provides a centralized dashboard where users can view their total balance, income, expenses, savings, and financial reports.

The main objective is to make personal financial management simple, organized, and accessible.

## ✨ Features

### 🔐 User Authentication
- User registration and login.
- JWT-based authentication.
- Secure password hashing using bcryptjs.
- Protected API routes.
- Token revocation support.

### 📊 Dashboard
- Overview of total balance.
- Income and expense summaries.
- Savings overview.
- Recent transaction history.
- Visual spending analytics.

### 💸 Transaction Management
- Add new income and expenses.
- Edit existing transactions.
- Delete transactions.
- Organize transactions by category.
- View transaction history.

### 🎯 Budget Management
- Create monthly budgets.
- Set category-wise spending limits.
- Track budget utilization.
- Monitor expenses against budgets.

### 🔄 Recurring Transactions
- Manage recurring income and expenses.
- Configure recurring transaction details.
- Automatically process scheduled transactions.

### 📈 Reports and Analytics
- Analyze spending patterns.
- View category-wise expenses.
- Generate financial summaries.
- Monitor income and expenses over time.

### ⚙️ Settings
- Manage application preferences.
- Access account-related settings.

### 🛡️ Security
- Password hashing with bcryptjs.
- JWT authentication.
- API rate limiting.
- Security headers.
- User ownership verification.
- Environment variable configuration.

## 🛠️ Technology Stack

| Technology | Purpose |
|---|---|
| HTML5 | Webpage structure |
| CSS3 | Styling and responsive design |
| JavaScript | Frontend functionality |
| Node.js | Backend runtime |
| Express.js | Backend framework |
| MySQL | Database management |
| bcryptjs | Password hashing |
| jsonwebtoken | Authentication |
| dotenv | Environment variables |
| Chart.js | Financial data visualization |
| Git & GitHub | Version control |
| Postman | API testing |

## 📂 Project Structure

```text
expense-tracker-website/
│
├── .env.example
├── .gitignore
├── .vscode/
│   └── settings.json
├── README.md
├── package.json
├── package-lock.json
├── server.js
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
│   │
│   ├── middleware/
│   │   ├── auth.js
│   │   ├── rateLimit.js
│   │   └── securityHeaders.js
│   │
│   ├── models/
│   │   ├── Budget.js
│   │   ├── Category.js
│   │   ├── RecurringTransaction.js
│   │   ├── RevokedToken.js
│   │   ├── Transaction.js
│   │   └── User.js
│   │
│   ├── routes/
│   │   ├── auth.js
│   │   ├── budgets.js
│   │   ├── categories.js
│   │   ├── recurring.js
│   │   ├── reports.js
│   │   └── transactions.js
│   │
│   ├── services/
│   │   └── recurring.js
│   │
│   └── utils/
│       ├── dates.js
│       ├── httpError.js
│       ├── money.js
│       └── ownership.js
│
└── tests/
    └── api.test.js
```

## ⚙️ Installation and Setup

Follow these steps to run the project locally.

### 1. Clone the Repository

```bash
git clone YOUR_GITHUB_REPOSITORY_URL
```

### 2. Navigate to the Project Directory

```bash
cd expense-tracker-website
```

### 3. Install Dependencies

```bash
npm install
```

### 4. Configure Environment Variables

Create a `.env` file in the root directory using `.env.example` as a reference.

```bash
cp .env.example .env
```

For Windows PowerShell:

```powershell
Copy-Item .env.example .env
```

Configure the required environment variables according to your project configuration.

Example:

```env
PORT=5000
JWT_SECRET=your_secure_secret
DB_HOST=localhost
DB_USER=root
DB_PASSWORD=your_database_password
DB_NAME=expense_tracker
```

**Note:** The exact variable names should match those used in your `src/config.js` and `src/db.js` files.

### 5. Set Up the Database

- Install and start MySQL.
- Create the required database.
- Configure the database credentials in `.env`.
- Ensure the application's database models and initialization logic are configured.

### 6. Start the Application

```bash
npm start
```

If your project has a development script configured:

```bash
npm run dev
```

### 7. Open the Application

Open your browser and visit:

```text
http://localhost:5000
```

Use the port configured in your environment variables if it is different.

## 🧪 Testing

The project includes API tests in the `tests/` directory.

Run the test suite using:

```bash
npm test
```

The exact test command depends on the scripts configured in `package.json`.

## 🔐 Security Implementation

Security is an important part of this application.

- **bcryptjs:** Hashes user passwords before database storage.
- **jsonwebtoken:** Generates and verifies authentication tokens.
- **Authentication Middleware:** Protects routes that require login.
- **Rate Limiting:** Helps prevent excessive API requests.
- **Security Headers:** Adds protective HTTP response headers.
- **Token Revocation:** Supports invalidating revoked authentication tokens.
- **Ownership Verification:** Ensures users can access only their own financial records.
- **Environment Variables:** Keeps sensitive configuration outside source code.

## 🚀 Future Enhancements

Some features that can be added in future versions:

- AI-powered financial insights.
- Monthly and yearly PDF reports.
- Receipt scanning using OCR.
- Advanced financial analytics.
- Recurring payment reminders.
- Mobile application integration.
- Improved data visualization.

## 🎯 Project Objectives

- Simplify personal income and expense management.
- Help users understand their spending habits.
- Improve monthly budget planning.
- Provide a secure platform for financial record management.
- Demonstrate practical full-stack web development concepts.

## 👨‍💻 Project Information

**Project Name:** Expense Tracker Website

**Project Type:** Full Stack Web Development

**Backend:** Node.js and Express.js

**Database:** MySQL

**Frontend:** HTML, CSS, and JavaScript

**Purpose:** Personal Finance Management

## 📄 License

This project is developed for educational and learning purposes.
