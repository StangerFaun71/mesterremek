// websocket/handler.js
const { all } = require("../config/db");
const { addClient, removeClient } = require("../services/broadcastService");

async function handleConnection(ws) {
  addClient(ws);

  const auctions = await all(`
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
  `);

  ws.send(
    JSON.stringify({
      type: "initial_auctions",
      payload: auctions,
    }),
  );

  ws.on("close", () => {
    removeClient(ws);
  });
}

module.exports = { handleConnection };
