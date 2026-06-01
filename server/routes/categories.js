// routes/categories.js
const express = require("express");
const { all } = require("../config/db");

const router = express.Router();

router.get("/", async (req, res) => {
  try {
    const cats = await all("SELECT * FROM categories");
    const result = await Promise.all(
      cats.map(async (c) => ({
        ...c,
        subcategories: await all(
          "SELECT * FROM subcategories WHERE category_id = ?",
          [c.id],
        ),
      })),
    );
    res.json(result);
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: "Server error" });
  }
});

module.exports = router;
