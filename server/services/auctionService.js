// services/auctionService.js
const { get, run, all } = require("../config/db");
const { broadcast } = require("./broadcastService");

//
const buildAuctionFilter = ({
  category,
  subcategory,
  active,
  minPrice,
  maxPrice,
  sortBy = "end_time",
}) => {
  let sql = `
    SELECT a.*, u.username as seller,
      c.name as category_name,
      sc.name as subcategory_name,
      (SELECT image_url FROM auction_images WHERE auction_id = a.id AND is_primary = 1 LIMIT 1) as primary_image_url,
      (SELECT COUNT(*) FROM bids WHERE auction_id = a.id) as bid_count,
      (SELECT MAX(created_at) FROM bids WHERE auction_id = a.id) as last_bid_time
    FROM auctions a
    LEFT JOIN users u ON a.seller_id = u.id
    LEFT JOIN categories c ON a.category_id = c.id
    LEFT JOIN subcategories sc ON a.subcategory_id = sc.id
    WHERE 1=1
  `;
  const params = [];

  if (category) {
    sql += " AND a.category_id = ?";
    params.push(category);
  }
  if (subcategory?.length) {
    const placeholders = subcategory.map(() => "?").join(",");
    sql += ` AND a.subcategory_id IN (${placeholders})`;
    params.push(...subcategory);
  }
  if (active === "true") {
    sql +=
      " AND datetime('now') BETWEEN datetime(a.start_time) AND datetime(a.end_time)";
    sql += " AND a.status = 'active'";
  }
  if (minPrice) {
    sql += " AND COALESCE(a.current_bid, a.starting_bid) >= ?";
    params.push(Number(minPrice));
  }
  if (maxPrice) {
    sql += " AND COALESCE(a.current_bid, a.starting_bid) <= ?";
    params.push(Number(maxPrice));
  }

  const validSortColumns = [
    "end_time",
    "created_at",
    "starting_bid",
    "current_bid",
  ];
  const safeSortBy = validSortColumns.includes(sortBy) ? sortBy : "end_time";
  sql += ` ORDER BY ${safeSortBy}`;

  return { sql, params };
};

// Seed category + subcategory
const seedCategories = async () => {
  const count = await get("SELECT COUNT(*) as count FROM categories");
  if (count.count > 0) return;

  const data = {
    Art: ["Paintings", "Prints", "Sculptures", "Other"],
    Electronics: ["Cameras", "Mobile Phones", "PCs", "Other"],
    Fashion: ["Clothings", "Jewellery", "Watches", "Other"],
    Other: ["Antiques", "Collectibles", "Furnitures", "Other"],
  };

  for (const [name, subs] of Object.entries(data)) {
    const { lastID } = await run("INSERT INTO categories (name) VALUES (?)", [
      name,
    ]);
    for (const sub of subs) {
      await run("INSERT INTO subcategories (category_id, name) VALUES (?, ?)", [
        lastID,
        sub,
      ]);
    }
  }
  console.log("Seeded categories & subcategories");
};

//
const checkAuctionStatus = async () => {
  try {
    const now = new Date().toISOString();

    // end ended auctions
    const endedAuctions = await all(
      `
      SELECT a.*, u.username as seller,
        c.name as category_name,
        sc.name as subcategory_name,
        (SELECT image_url FROM auction_images WHERE auction_id = a.id AND is_primary = 1 LIMIT 1) as primary_image_url
      FROM auctions a 
      LEFT JOIN users u ON a.seller_id = u.id
      LEFT JOIN categories c ON a.category_id = c.id
      LEFT JOIN subcategories sc ON a.subcategory_id = sc.id
      WHERE a.status = 'active' 
        AND datetime(a.end_time) < datetime(?)
      `,
      [now],
    );

    if (endedAuctions.length > 0) {
      await run(
        `
        UPDATE auctions 
        SET status = 'ended' 
        WHERE status = 'active' 
          AND datetime(end_time) < datetime(?)
        `,
        [now],
      );

      for (const auction of endedAuctions) {
        const winner = await get(
          `SELECT user_id FROM bids 
           WHERE auction_id = ? AND amount = ? 
           ORDER BY created_at DESC LIMIT 1`,
          [auction.id, auction.current_bid],
        );
        auction.winner_id = winner ? winner.user_id : null;
        broadcast("auction_ended", auction);
      }
    }

    // activate pending auctions
    const pendingToActivate = await all(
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
      WHERE a.status = 'pending' 
        AND datetime(a.start_time) <= datetime(?)
        AND datetime(a.end_time) > datetime(?)
      `,
      [now, now],
    );

    if (pendingToActivate.length > 0) {
      await run(
        `
        UPDATE auctions 
        SET status = 'active' 
        WHERE status = 'pending' 
          AND datetime(start_time) <= datetime(?)
          AND datetime(end_time) > datetime(?)
        `,
        [now, now],
      );

      // Broadcast each activated auction
      for (const auction of pendingToActivate) {
        broadcast("auction_updated", auction);
      }
    }
  } catch (err) {
    console.error("Error checking auction status:", err);
  }
};

module.exports = {
  buildAuctionFilter,
  seedCategories,
  checkAuctionStatus,
};
