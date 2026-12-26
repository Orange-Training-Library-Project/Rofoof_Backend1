const express = require("express");
const db = require("../firebase");
const requireAuth = require("../middleware/auth");

const router = express.Router();

router.use(requireAuth);

router.get("/", async (req, res) => {
  try {
    const snap = await db.ref("favorites").orderByChild("userId").equalTo(req.user.userId).once("value");

    const favorites = [];
    snap.forEach((fav) => {
      favorites.push(fav.val());
    });

    favorites.sort((a, b) => b.createdAt - a.createdAt);

    res.json({ favorites });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Something went wrong" });
  }
});

router.post("/", async (req, res) => {
  try {
    const { bookId } = req.body;
    const userId = req.user.userId;

    if (!bookId || typeof bookId !== "string") {
      return res.status(400).json({ error: "bookId is required" });
    }

    const bookSnap = await db.ref(`books/${bookId}`).once("value");
    if (!bookSnap.exists()) {
      return res.status(404).json({ error: "Book not found" });
    }

    const favRef = db.ref(`favorites/${userId}_${bookId}`);
    const favSnap = await favRef.once("value");
    if (favSnap.exists()) {
      return res.status(409).json({ error: "Book already in favorites" });
    }

    const favorite = { userId, bookId, createdAt: Date.now() };
    await favRef.set(favorite);

    res.status(201).json(favorite);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Something went wrong" });
  }
});

router.delete("/:bookId", async (req, res) => {
  try {
    const favRef = db.ref(`favorites/${req.user.userId}_${req.params.bookId}`);
    const favSnap = await favRef.once("value");

    if (!favSnap.exists()) {
      return res.status(404).json({ error: "Book is not in favorites" });
    }

    await favRef.remove();
    res.json({ message: "Removed from favorites" });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Something went wrong" });
  }
});

module.exports = router;