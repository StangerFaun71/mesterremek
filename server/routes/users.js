// routes/users.js
const express = require("express");
const auth = require("../middleware/auth");
const { get, all } = require("../config/db");

const router = express.Router();

router.get("/me", auth, async (req, res) => {
  try {
    const user = await get(
      "SELECT id, username, email, created_at FROM users WHERE id = ?",
      [req.user.id],
    );

    const [auctionsCount, bidsCount] = await Promise.all([
      get("SELECT COUNT(*) as count FROM auctions WHERE seller_id = ?", [
        req.user.id,
      ]),
      get("SELECT COUNT(*) as count FROM bids WHERE user_id = ?", [
        req.user.id,
      ]),
    ]);

    res.json({
      ...user,
      stats: {
        auctions: auctionsCount.count,
        bids: bidsCount.count,
      },
    });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: "Server error" });
  }
});

router.get("/me/auctions", auth, async (req, res) => {
  try {
    const auctions = await all(
      `SELECT a.*, u.username as seller,
        c.name as category_name,
        sc.name as subcategory_name,
        (SELECT image_url FROM auction_images WHERE auction_id = a.id AND is_primary = 1 LIMIT 1) as primary_image_url
      FROM auctions a
      LEFT JOIN users u ON a.seller_id = u.id
      LEFT JOIN categories c ON a.category_id = c.id
      LEFT JOIN subcategories sc ON a.subcategory_id = sc.id
      WHERE a.seller_id = ?
      ORDER BY a.created_at DESC`,
      [req.user.id],
    );
    res.json(auctions);
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: "Server error" });
  }
});

router.get("/me/won", auth, async (req, res) => {
  try {
    const auctions = await all(
      `SELECT a.*, u.username as seller,
        c.name as category_name,
        sc.name as subcategory_name,
        (SELECT image_url FROM auction_images WHERE auction_id = a.id AND is_primary = 1 LIMIT 1) as primary_image_url
      FROM auctions a
      LEFT JOIN users u ON a.seller_id = u.id
      LEFT JOIN categories c ON a.category_id = c.id
      LEFT JOIN subcategories sc ON a.subcategory_id = sc.id
      WHERE a.status = 'ended'
        AND a.current_bid IS NOT NULL
        AND EXISTS (
          SELECT 1 FROM bids b
          WHERE b.auction_id = a.id
            AND b.user_id = ?
            AND b.amount = a.current_bid
        )
      ORDER BY a.end_time DESC`,
      [req.user.id],
    );
    res.json(auctions);
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: "Server error" });
  }
});

module.exports = router;
