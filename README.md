# 💰 Personal Expense Tracker

A simple and user-friendly web application to manage personal finances by tracking income, expenses, savings, and monthly budgets.

## 📌 About the Project

The **Personal Expense Tracker** is a full-stack web application designed to help users monitor and manage their daily financial activities.

Users can record their income and expenses, organize transactions into different categories, set monthly budgets, and analyze their spending habits through interactive charts and financial summaries.

The main goal of this project is to make personal financial management easier, more organized, and more efficient.

## ✨ Features

- **User Authentication:** Secure user registration and login.
- **Dashboard:** View overall financial information in one place.
- **Income Management:** Add and manage income records.
- **Expense Management:** Add, edit, and delete daily expenses.
- **Category Management:** Organize expenses into categories such as Food, Transport, Shopping, and Utilities.
- **Spending Overview:** Visualize monthly income and expenses.
- **Expense Analytics:** View category-wise spending through charts.
- **Budget Management:** Set monthly spending limits and track budget usage.
- **Transaction History:** View and manage previous transactions.
- **Responsive Design:** Access the application across different screen sizes.

## 🖥️ Dashboard Preview

The dashboard provides a quick overview of:

- Total Balance
- Total Income
- Total Expenses
- Total Savings
- Monthly Spending Overview
- Expense by Category
- Budget Status

## 🛠️ Tech Stack

### Frontend
- HTML5
- CSS3
- JavaScript
- Chart.js

### Backend
- Node.js
- Express.js

### Database
- MySQL

### Authentication & Security
- bcryptjs – Password hashing
- jsonwebtoken – JWT-based authentication
- dotenv – Environment variable management

### Development Tools
- Visual Studio Code
- Git & GitHub
- Postman

## 📂 Project Structure

```text
Expense-Tracker/
│
├── frontend/
│   ├── index.html
│   ├── dashboard.html
│   ├── transactions.html
│   ├── budgets.html
│   ├── css/
│   │   └── style.css
│   ├── js/
│   │   └── script.js
│   └── assets/
│
├── backend/
│   ├── config/
│   │   └── db.js
│   ├── controllers/
│   │   ├── authController.js
│   │   ├── transactionController.js
│   │   └── budgetController.js
│   ├── middleware/
│   │   └── authMiddleware.js
│   ├── routes/
│   │   ├── authRoutes.js
│   │   ├── transactionRoutes.js
│   │   └── budgetRoutes.js
│   ├── .env
│   ├── server.js
│   └── package.json
│
├── .gitignore
└── README.md
```

*The structure is a suggested organization and can be adjusted according to the actual implementation.*

## ⚙️ Installation and Setup

### 1. Clone the Repository

```bash
git clone YOUR_GITHUB_REPOSITORY_URL
```

### 2. Navigate to the Project

```bash
cd Expense-Tracker
```

### 3. Install Backend Dependencies

```bash
cd backend
npm install
```

### 4. Configure Environment Variables

Create a `.env` file inside the backend folder.

```env
PORT=5000
DB_HOST=localhost
DB_USER=root
DB_PASSWORD=your_password
DB_NAME=expense_tracker
JWT_SECRET=your_secret_key
```

### 5. Set Up the Database

Create a MySQL database:

```sql
CREATE DATABASE expense_tracker;
```

Configure the database connection in the backend.

### 6. Start the Backend Server

```bash
npm start
```

Or, if using nodemon:

```bash
npm run dev
```

### 7. Run the Frontend

Open the frontend's `index.html` file in your browser or use the VS Code Live Server extension.

## 🔐 Security

- Passwords are hashed before being stored.
- JWT tokens are used to authenticate users.
- Environment variables protect sensitive configuration.
- Protected routes restrict access to authenticated users.
- User-specific database queries prevent access to other users' financial records.

## 🚀 Future Enhancements

- AI-based spending analysis and financial suggestions.
- Monthly and yearly downloadable reports.
- Receipt scanning using OCR.
- Recurring expense tracking.
- Dark mode.
- Mobile application integration.

## 🎯 Project Objectives

- Improve personal financial awareness.
- Simplify daily income and expense tracking.
- Encourage better budgeting habits.
- Provide visual insights into spending patterns.
- Develop practical full-stack web development skills.

## 👨‍💻 Contributors

Developed as a collaborative Full Stack Web Development project.

**Project:** Personal Expense Tracker

## 📄 License

This project is developed for educational purposes.
