const express = require("express");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const rateLimit = require("express-rate-limit");
const db = require("../firebase");

const router = express.Router();


const loginLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 5,
  message: { error: "Too many login attempts, please try again in a minute" },
  standardHeaders: true,
  legacyHeaders: false,
});


const registerLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 10,
  message: { error: "Too many accounts created, please try again later" },
  standardHeaders: true,
  legacyHeaders: false,
});

router.post("/register", registerLimiter, async (req, res) => {
  try {
    const { username, email, password, fullName } = req.body;

    if (!username || !email || !password) {
      return res.status(400).json({ error: "username, email and password are required" });
    }
    if (password.length < 8) {
      return res.status(400).json({ error: "Password must be at least 8 characters" });
    }

    const cleanEmail = email.toLowerCase().trim();
    const usersRef = db.ref("users");

    const emailSnap = await usersRef.orderByChild("email").equalTo(cleanEmail).once("value");
    if (emailSnap.exists()) {
      return res.status(409).json({ error: "Email already in use" });
    }

    const usernameSnap = await usersRef.orderByChild("username").equalTo(username).once("value");
    if (usernameSnap.exists()) {
      return res.status(409).json({ error: "Username already taken" });
    }

    const passwordHash = await bcrypt.hash(password, 10);

    const newUserRef = usersRef.push();
    const newUser = {
      username,
      email: cleanEmail,
      passwordHash,
      fullName: fullName || "",
      bio: "",
      profilePictureUrl: "",
      createdAt: Date.now(),
    };
    await newUserRef.set(newUser);

    const token = jwt.sign(
      { userId: newUserRef.key, username },
      process.env.JWT_SECRET,
      { expiresIn: "1d" }
    );

    const { passwordHash: _, ...safeUser } = newUser;
    res.status(201).json({ user: { id: newUserRef.key, ...safeUser }, token });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Something went wrong" });
  }
});


router.post("/login", loginLimiter, async (req, res) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({ error: "email and password are required" });
    }

    const cleanEmail = email.toLowerCase().trim();
    const snap = await db.ref("users").orderByChild("email").equalTo(cleanEmail).once("value");

    if (!snap.exists()) {
      return res.status(401).json({ error: "Invalid email or password" });
    }

    const data = snap.val();
    const userId = Object.keys(data)[0];
    const user = data[userId];

    const isMatch = await bcrypt.compare(password, user.passwordHash);
    if (!isMatch) {
      return res.status(401).json({ error: "Invalid email or password" });
    }

    const token = jwt.sign(
      { userId, username: user.username },
      process.env.JWT_SECRET,
      { expiresIn: "1d" }
    );

    const { passwordHash: _, ...safeUser } = user;
    res.json({ user: { id: userId, ...safeUser }, token });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Something went wrong" });
  }
});

module.exports = router;