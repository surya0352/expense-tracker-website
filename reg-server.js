const express = require('express');
const mongoose = require('mongoose');
const session = require('express-session');
const path = require('path');

const app = express();
const port = 3000;



// DATABASE CONNECTION

mongoose.connect('mongodb://127.0.0.1:27017/registrationDB')
  .then(() => console.log('Connected to MongoDB'))
  .catch(err => console.error(err));


// SCHEMA & MODEL

const userSchema = new mongoose.Schema({
  name: {
    type: String,
    required: true
  },
  email: {
    type: String,
    required: true,
    unique: true
  },
  password: {
    type: String,
    required: true
  }
});

const User = mongoose.model('User', userSchema);


// MIDDLEWARE


app.use(express.urlencoded({ extended: true }));
app.use(express.static(path.join(__dirname, 'public')));

app.use(session({
  secret: "secretkey",
  resave: false,
  saveUninitialized: false
}));


// ROUTES


// Home Route
app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'reg-page.html'));
});


// Register Route
app.post('/register', async (req, res) => {
  try {
    const { name, email, password } = req.body;

    const newUser = new User({ name, email, password });
    await newUser.save();

    console.log(newUser);

    res.redirect('/login-page.html');

  } catch (err) {
    console.log(err);
    res.send("Error in registration");
  }
});


// Login Route
app.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body;

    const user = await User.findOne({ email });

    if (!user) return res.send("User not found");
    if (user.password !== password) return res.send("Invalid password");

    req.session.userName = user.name;

    res.redirect('/dashboard');

  } catch (err) {
    console.log(err);
    res.send("Error in login");
  }
});


// Dashboard Route (Protected)
app.get('/dashboard', (req, res) => {
  if (!req.session.userName) {
    return res.redirect('/login-page.html');
  }

  res.sendFile(path.join(__dirname, 'public', 'dashboard.html'));
});


// API to Send Logged-in User Name
app.get('/get-user', (req, res) => {
  if (req.session.userName) {
    res.json({ name: req.session.userName });
  } else {
    res.json({ name: "Guest" });
  }
});


// START SERVER (ALWAYS LAST)

app.listen(port, () => {
  console.log(`Server running at http://localhost:${port}`);
});
