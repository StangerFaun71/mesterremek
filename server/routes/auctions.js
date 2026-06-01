// routes/auctions.js
const express = require("express");
const fs = require("fs");
const path = require("path");
const auth = require("../middleware/auth");
const { getDB, run, get, all } = require("../config/db");
const { upload, uploadDir } = require("../config/uploadConfig");
const { broadcast } = require("../services/broadcastService");
const { buildAuctionFilter } = require("../services/auctionService");

const router = express.Router();

// GET /api/auctions
router.get("/", async (req, res) => {
  try {
    const { sql, params } = buildAuctionFilter(req.query);
    const auctions = await all(sql, params);
    res.json(auctions);
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: "Server error" });
  }
});

// GET /api/auctions/:id
router.get("/:id", async (req, res) => {
  try {
    const auction = await get(
      `SELECT a.*, u.username as seller, u.email as seller_email,
      c.name as category_name, sc.name as subcategory_name,
      (SELECT image_url FROM auction_images WHERE auction_id = a.id AND is_primary = 1 LIMIT 1) as primary_image_url
      FROM auctions a 
      LEFT JOIN users u ON a.seller_id = u.id
      LEFT JOIN categories c ON a.category_id = c.id
      LEFT JOIN subcategories sc ON a.subcategory_id = sc.id
      WHERE a.id = ?`,
      [req.params.id],
    );

    if (!auction) return res.status(404).json({ error: "Auction not found" });

    const [bids, images] = await Promise.all([
      all(
        `SELECT b.*, u.username 
        FROM bids b 
        LEFT JOIN users u ON b.user_id = u.id 
        WHERE b.auction_id = ? 
        ORDER BY b.amount DESC, b.created_at DESC`,
        [req.params.id],
      ),
      all(
        "SELECT * FROM auction_images WHERE auction_id = ? ORDER BY is_primary DESC, id ASC",
        [req.params.id],
      ),
    ]);

    res.json({ auction, bids, images });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: "Server error" });
  }
});

// POST /api/auctions (create)
router.post("/", auth, upload.array("images", 10), async (req, res) => {
  try {
    const {
      title,
      description,
      category_id,
      subcategory_id,
      starting_bid,
      start_time,
      end_time,
    } = req.body;

    if (!title || !starting_bid || !start_time || !end_time || !category_id) {
      return res.status(400).json({ error: "Missing required fields" });
    }

    const start = new Date(start_time);
    const end = new Date(end_time);
    if (end <= start) {
      return res
        .status(400)
        .json({ error: "End time must be after start time" });
    }
    if (end <= new Date()) {
      return res.status(400).json({ error: "End time must be in the future" });
    }

    const db = await getDB();
    await run("BEGIN TRANSACTION");

    const startUTC = new Date(start_time).toISOString();
    const endUTC = new Date(end_time).toISOString();
    const nowUTC = new Date().toISOString();
    const initialStatus =
      startUTC <= nowUTC && endUTC > nowUTC ? "active" : "pending";

    try {
      const { lastID } = await run(
        `INSERT INTO auctions (
          title, description, seller_id, category_id, subcategory_id,
          starting_bid, start_time, end_time, status
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          title,
          description,
          req.user.id,
          category_id,
          subcategory_id || null,
          starting_bid,
          startUTC,
          endUTC,
          initialStatus,
        ],
      );

      if (req.files && req.files.length > 0) {
        for (let i = 0; i < req.files.length; i++) {
          const file = req.files[i];
          await run(
            "INSERT INTO auction_images (auction_id, image_url, is_primary) VALUES (?, ?, ?)",
            [lastID, `/uploads/${file.filename}`, i === 0 ? 1 : 0],
          );
        }
      }

      await run("COMMIT");

      const auction = await get(
        `SELECT a.*, u.username as seller,
        c.name as category_name,
        sc.name as subcategory_name
        FROM auctions a 
        LEFT JOIN users u ON a.seller_id = u.id
        LEFT JOIN categories c ON a.category_id = c.id
        LEFT JOIN subcategories sc ON a.subcategory_id = sc.id
        WHERE a.id = ?`,
        [lastID],
      );

      const images = await all(
        "SELECT * FROM auction_images WHERE auction_id = ? ORDER BY is_primary DESC, id ASC",
        [lastID],
      );

      const primary = images.find((img) => img.is_primary) || images[0];
      auction.primary_image_url = primary ? primary.image_url : null;
      auction.images = images;

      broadcast("auction_created", auction);
      res.status(201).json(auction);
    } catch (error) {
      await run("ROLLBACK");
      throw error;
    }
  } catch (e) {
    console.error(e);
    if (req.files) {
      req.files.forEach((file) => {
        fs.unlink(file.path, (err) => {
          if (err) console.error(`Failed to delete file: ${file.path}`);
        });
      });
    }
    res.status(500).json({ error: "Server error" });
  }
});

// PUT /api/auctions/:id (update)
router.put("/:id", auth, upload.array("images", 10), async (req, res) => {
  try {
    const auctionId = req.params.id;
    const auction = await get("SELECT * FROM auctions WHERE id = ?", [
      auctionId,
    ]);
    if (!auction) return res.status(404).json({ error: "Auction not found" });
    if (auction.seller_id !== req.user.id)
      return res.status(403).json({ error: "Not authorized" });

    let {
      title,
      description,
      category_id,
      subcategory_id,
      starting_bid,
      start_time,
      end_time,
    } = req.body;

    let deletedImageIds = [];
    if (req.body.deleted_images) {
      try {
        deletedImageIds = JSON.parse(req.body.deleted_images);
        if (!Array.isArray(deletedImageIds)) {
          throw new Error("deleted_images must be an array");
        }
      } catch (e) {
        return res.status(400).json({ error: "Invalid deleted_images format" });
      }
    }

    if (start_time) start_time = new Date(start_time).toISOString();
    if (end_time) end_time = new Date(end_time).toISOString();

    const allowedFields = [];
    if (auction.status === "pending") {
      allowedFields.push(
        "title",
        "description",
        "category_id",
        "subcategory_id",
        "starting_bid",
        "start_time",
        "end_time",
      );
    } else if (auction.status === "active") {
      allowedFields.push("title", "description");
    } else {
      return res
        .status(400)
        .json({ error: "Cannot edit ended or cancelled auction" });
    }

    const updates = [];
    const values = [];

    if (allowedFields.includes("title") && title !== undefined) {
      updates.push("title = ?");
      values.push(title);
    }
    if (allowedFields.includes("description") && description !== undefined) {
      updates.push("description = ?");
      values.push(description);
    }
    if (allowedFields.includes("category_id") && category_id !== undefined) {
      updates.push("category_id = ?");
      values.push(category_id);
    }
    if (allowedFields.includes("subcategory_id")) {
      updates.push("subcategory_id = ?");
      values.push(subcategory_id || null);
    }
    if (allowedFields.includes("starting_bid") && starting_bid !== undefined) {
      updates.push("starting_bid = ?");
      values.push(starting_bid);
    }
    if (allowedFields.includes("start_time") && start_time !== undefined) {
      updates.push("start_time = ?");
      values.push(start_time);
    }
    if (allowedFields.includes("end_time") && end_time !== undefined) {
      updates.push("end_time = ?");
      values.push(end_time);
    }

    let newStatus = auction.status;
    if (
      allowedFields.includes("start_time") ||
      allowedFields.includes("end_time")
    ) {
      const newStart = start_time
        ? new Date(start_time)
        : new Date(auction.start_time);
      const newEnd = end_time ? new Date(end_time) : new Date(auction.end_time);
      const now = new Date();

      if (newEnd <= now) {
        newStatus = "ended";
      } else if (newStart <= now && newEnd > now) {
        newStatus = "active";
      } else {
        newStatus = "pending";
      }

      updates.push("status = ?");
      values.push(newStatus);
    }

    const db = await getDB();
    await run("BEGIN TRANSACTION");

    try {
      if (updates.length > 0) {
        values.push(auctionId);
        await run(
          `UPDATE auctions SET ${updates.join(", ")} WHERE id = ?`,
          values,
        );
      }

      await run("COMMIT");

      // Fetch updated auction and broadcast
      const updatedAuction = await get(
        `SELECT a.*, u.username as seller, c.name as category_name, sc.name as subcategory_name
         FROM auctions a 
         LEFT JOIN users u ON a.seller_id = u.id
         LEFT JOIN categories c ON a.category_id = c.id
         LEFT JOIN subcategories sc ON a.subcategory_id = sc.id
         WHERE a.id = ?`,
        [auctionId],
      );

      const images = await all(
        "SELECT * FROM auction_images WHERE auction_id = ? ORDER BY is_primary DESC, id ASC",
        [auctionId],
      );

      const primary = images.find((img) => img.is_primary) || images[0];
      updatedAuction.primary_image_url = primary ? primary.image_url : null;
      updatedAuction.images = images;

      broadcast("auction_updated", updatedAuction);
      res.json(updatedAuction);
    } catch (error) {
      await run("ROLLBACK");
      throw error;
    }
  } catch (e) {
    console.error(e);
    if (req.files) req.files.forEach((file) => fs.unlink(file.path, () => {}));
    res.status(500).json({ error: "Server error" });
  }
});

// DELETE /api/auctions/:id
router.delete("/:id", auth, async (req, res) => {
  try {
    const auctionId = req.params.id;
    const auction = await get("SELECT * FROM auctions WHERE id = ?", [
      auctionId,
    ]);
    if (!auction) return res.status(404).json({ error: "Auction not found" });
    if (auction.seller_id !== req.user.id)
      return res.status(403).json({ error: "Not authorized" });

    // Prevent deletion if bids exist
    const bidCount = await get(
      "SELECT COUNT(*) as count FROM bids WHERE auction_id = ?",
      [auctionId],
    );
    if (bidCount.count > 0) {
      return res.status(400).json({ error: "Cannot delete auction with bids" });
    }

    // Delete image files from disk
    const images = await all(
      "SELECT image_url FROM auction_images WHERE auction_id = ?",
      [auctionId],
    );
    images.forEach((img) => {
      const filePath = path.join(uploadDir, path.basename(img.image_url));
      fs.unlink(filePath, (err) => {
        if (err) console.error(`Failed to delete file: ${filePath}`);
      });
    });

    await run("DELETE FROM auctions WHERE id = ?", [auctionId]);

    broadcast("auction_deleted", { id: auctionId });

    res.json({ message: "Auction deleted successfully" });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: "Server error" });
  }
});

// POST /api/auctions/:id/bid
router.post("/:id/bid", auth, async (req, res) => {
  try {
    const { amount } = req.body;
    const auctionId = req.params.id;

    if (!amount || amount <= 0 || !Number.isInteger(amount)) {
      return res.status(400).json({ error: "Invalid bid amount" });
    }

    // Get auction details
    const auction = await get(
      `SELECT a.*, u.username as seller 
      FROM auctions a 
      LEFT JOIN users u ON a.seller_id = u.id 
      WHERE a.id = ?`,
      [auctionId],
    );

    if (!auction) {
      return res.status(404).json({ error: "Auction not found" });
    }

    if (auction.status !== "active") {
      return res.status(400).json({ error: "Auction is not active" });
    }

    if (new Date() > new Date(auction.end_time)) {
      return res.status(400).json({ error: "Auction has ended" });
    }

    if (new Date() < new Date(auction.start_time)) {
      return res.status(400).json({ error: "Auction has not started yet" });
    }

    // Check minimum bid (5% increment)
    const currentPrice = auction.current_bid || auction.starting_bid;
    const minimumBid = currentPrice + currentPrice * 0.05;
    if (amount < minimumBid) {
      return res.status(400).json({
        error: `Bid must be at least $${minimumBid.toFixed(2)}`,
      });
    }

    // User cannot bid on their own auction
    if (auction.seller_id === req.user.id) {
      return res
        .status(400)
        .json({ error: "You cannot bid on your own auction" });
    }

    // Create bid
    await run(
      "INSERT INTO bids (auction_id, user_id, amount) VALUES (?, ?, ?)",
      [auctionId, req.user.id, amount],
    );

    // Update auction current bid
    await run("UPDATE auctions SET current_bid = ? WHERE id = ?", [
      amount,
      auctionId,
    ]);

    // Get updated auction
    const updatedAuction = await get(
      `
        SELECT a.*, u.username as seller,
        c.name as category_name,
        sc.name as subcategory_name,
        (
          SELECT image_url
          FROM auction_images
          WHERE auction_id = a.id AND is_primary = 1
          LIMIT 1
        ) AS primary_image_url,
        (SELECT COUNT(*) FROM bids WHERE auction_id = a.id) as bid_count,
        (SELECT MAX(created_at) FROM bids WHERE auction_id = a.id) as last_bid_time
        FROM auctions a
        LEFT JOIN users u ON a.seller_id = u.id
        LEFT JOIN categories c ON a.category_id = c.id
        LEFT JOIN subcategories sc ON a.subcategory_id = sc.id
        WHERE a.id = ?
      `,
      [auctionId],
    );

    const images = await all(
      "SELECT * FROM auction_images WHERE auction_id = ? ORDER BY is_primary DESC, id ASC",
      [auctionId],
    );
    updatedAuction.images = images;

    // Get the complete bid information for WebSocket broadcast
    const bidDetails = await get(
      `SELECT b.*, u.username 
      FROM bids b 
      LEFT JOIN users u ON b.user_id = u.id 
      WHERE b.auction_id = ? 
      ORDER BY b.created_at DESC 
      LIMIT 1`,
      [auctionId],
    );

    broadcast("auction_updated", updatedAuction);
    broadcast("bid_update", {
      auction: updatedAuction,
      bid: bidDetails,
    });

    res.json({
      message: "Bid placed successfully",
      auction: updatedAuction,
    });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: "Server error" });
  }
});

// PUT /api/auctions/:id/status
router.put("/:id/status", auth, async (req, res) => {
  try {
    const { status } = req.body;
    const validStatuses = ["pending", "active", "ended", "cancelled"];

    if (!validStatuses.includes(status)) {
      return res.status(400).json({ error: "Invalid status" });
    }

    await run("UPDATE auctions SET status = ? WHERE id = ?", [
      status,
      req.params.id,
    ]);

    const auction = await get(
      `SELECT a.*, u.username as seller,
      c.name as category_name,
      sc.name as subcategory_name
      FROM auctions a 
      LEFT JOIN users u ON a.seller_id = u.id
      LEFT JOIN categories c ON a.category_id = c.id
      LEFT JOIN subcategories sc ON a.subcategory_id = sc.id
      WHERE a.id = ?`,
      [req.params.id],
    );

    // Broadcast status change
    if (status === "ended") {
      broadcast("auction_ended", auction);
    } else {
      broadcast("auction_updated", auction);
    }

    res.json({ message: "Status updated", auction });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: "Server error" });
  }
});

module.exports = router;
