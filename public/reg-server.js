const e = require('express');
const express = require('express');
const mongoose = require('mongoose');
const path = require('path');
const port =  3000;

const app = express();

app.listen(port, () => {
  console.log(`Registration server is running on http://localhost:${port}`);
});

app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, 'reg-page.html'));
}); 

app.use(express.static(path.join(__dirname)));
app.use(express.static(path.join(__dirname, 'assets')));

app.use(e.urlencoded({ extended: true }));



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
