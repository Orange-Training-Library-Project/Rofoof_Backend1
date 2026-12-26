const express = require("express");
const db = require("../firebase");
const requireAuth = require("../middleware/auth");
const bcrypt = require("bcryptjs");

const router = express.Router();

router.get("/me", requireAuth, async (req, res) => {
  try {
    const snap = await db.ref(`users/${req.user.userId}`).once("value");

    if (!snap.exists()) {
      return res.status(404).json({ error: "User not found" });
    }

    const { passwordHash, ...safeUser } = snap.val();
    res.json({ id: req.user.userId, ...safeUser });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Something went wrong" });
  }
});

router.patch("/me", requireAuth, async (req, res) => {
  try {
    const userId = req.user.userId;
    const userRef = db.ref(`users/${userId}`);

    const allowed = ["username", "email", "fullName", "bio", "profilePictureUrl"];
    const updates = {};
    for (const field of allowed) {
      if (req.body[field] !== undefined) {
        updates[field] = req.body[field];
      }
    }

    if (Object.keys(updates).length === 0) {
      return res.status(400).json({ error: "No valid fields to update" });
    }

    for (const [key, value] of Object.entries(updates)) {
      if (typeof value !== "string") {
        return res.status(400).json({ error: `${key} must be a string` });
      }
    }

    if (updates.email) {
      updates.email = updates.email.toLowerCase().trim();
      const snap = await db.ref("users").orderByChild("email").equalTo(updates.email).once("value");
      if (snap.exists() && !snap.hasChild(userId)) {
        return res.status(409).json({ error: "Email already in use" });
      }
    }

    if (updates.username) {
      const snap = await db.ref("users").orderByChild("username").equalTo(updates.username).once("value");
      if (snap.exists() && !snap.hasChild(userId)) {
        return res.status(409).json({ error: "Username already taken" });
      }
    }

    const current = await userRef.once("value");
    if (!current.exists()) {
      return res.status(404).json({ error: "User not found" });
    }
    await userRef.update(updates);

    const updated = await userRef.once("value");
    const { passwordHash, ...safeUser } = updated.val();
    res.json({ id: userId, ...safeUser });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Something went wrong" });
  }
});

router.patch("/me/password", requireAuth, async (req, res) => {
  try {
    const { currentPassword, newPassword } = req.body;

    if (!currentPassword || !newPassword) {
      return res.status(400).json({ error: "currentPassword and newPassword are required" });
    }
    if (newPassword.length < 8) {
      return res.status(400).json({ error: "New password must be at least 8 characters" });
    }
    if (newPassword === currentPassword) {
      return res.status(400).json({ error: "New password must be different from the current one" });
    }

    const userRef = db.ref(`users/${req.user.userId}`);
    const snap = await userRef.once("value");
    if (!snap.exists()) {
      return res.status(404).json({ error: "User not found" });
    }

    const isMatch = await bcrypt.compare(currentPassword, snap.val().passwordHash);
    if (!isMatch) {
      return res.status(400).json({ error: "Current password is incorrect" });
    }

    const passwordHash = await bcrypt.hash(newPassword, 10);
    await userRef.update({ passwordHash });

    res.json({ message: "Password updated successfully" });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Something went wrong" });
  }
});

router.delete("/me", requireAuth, async (req, res) => {
  try {
    const userId = req.user.userId;
    const { password } = req.body;

    if (!password) {
      return res.status(400).json({ error: "password is required to delete the account" });
    }

    const userSnap = await db.ref(`users/${userId}`).once("value");
    if (!userSnap.exists()) {
      return res.status(404).json({ error: "User not found" });
    }

    const isMatch = await bcrypt.compare(password, userSnap.val().passwordHash);
    if (!isMatch) {
      return res.status(400).json({ error: "Password is incorrect" });
    }

    const favSnap = await db.ref("favorites").orderByChild("userId").equalTo(userId).once("value");

    const deletes = {};
    deletes[`users/${userId}`] = null;
    favSnap.forEach((fav) => {
      deletes[`favorites/${fav.key}`] = null;
    });

    await db.ref().update(deletes);

    res.json({ message: "Account deleted successfully" });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Something went wrong" });
  }
});


module.exports = router;