const express = require('express');
const mongoose = require('mongoose');
const path = require('path');

const app = express();
const port = 3000;

/* Middleware */
app.use(express.urlencoded({ extended: true }));


app.use(express.static(path.join(__dirname, 'public')));

/* Home route */
app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'reg-page.html'));
});

/* Start server */
app.listen(port, () => {
  console.log(`Registration server is running on http://localhost:${port}`);
});


// MongoDB connection

mongoose.connect('mongodb://127.0.0.1:27017/registrationDB')
  .then(() => console.log('Connected to MongoDB'))
  .catch(err => console.error(err));

let userSchema = new mongoose.Schema({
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



const User = mongoose.model('data', userSchema);

app.post('/register', async (req, res) => {
  const { name, email, password } = req.body;
  const newUser = new User({
    name,
    email,
    password,
  });
  await newUser.save()
  console.log(newUser);
  res.send('Registration successful!');
});


app.post('/login', async (req, res) => {
  const { email, password } = req.body;

  try {
    const user = await User.findOne({ email: email });

    if (!user) {
      return res.send("User not found");x
    }

    if (user.password !== password) {
      return res.send("Invalid password");
    }

    res.redirect('/dashboard.html');

  } catch (err) {
    console.log(err);
    res.send("Error during login");
  }
});
