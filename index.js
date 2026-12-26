require("dotenv").config();
const express = require("express");
const cors = require("cors");
const db = require("./firebase");

const app = express();
app.use(cors({ origin: process.env.FRONTEND_URL }));
app.use(express.json());

app.get("/health", (req, res) => {
  res.json({ status: "ok", service: "auth" });
});

app.get("/test-db", async (req, res) => {
  const snapshot = await db.ref("users").once("value");
  res.json({ usersCount: snapshot.numChildren() });
});

const authRoutes = require("./routes/auth");
app.use("/api/auth", authRoutes);

const userRoutes = require("./routes/users");
app.use("/api/users", userRoutes);

const favoriteRoutes = require("./routes/favorites");
app.use("/api/favorites", favoriteRoutes);

app.listen(process.env.PORT, () => {
  console.log(`Auth service running on port ${process.env.PORT}`);
});
