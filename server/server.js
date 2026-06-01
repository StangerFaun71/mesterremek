// server.js
require("dotenv").config();
const express = require("express");
const cors = require("cors");
const bodyParser = require("body-parser");
const http = require("http");
const WebSocket = require("ws");
const path = require("path");

const { getDB } = require("./config/db");
const { uploadDir } = require("./config/uploadConfig");
const { PORT } = require("./config/constants");
const {
  seedCategories,
  checkAuctionStatus,
} = require("./services/auctionService");
const { handleConnection } = require("./websocket/handler");

// Import route modules
const authRoutes = require("./routes/auth");
const categoriesRoutes = require("./routes/categories");
const auctionsRoutes = require("./routes/auctions");
const usersRoutes = require("./routes/users");

const app = express();
const server = http.createServer(app);
const wss = new WebSocket.Server({ server });

// WebSocket
wss.on("connection", handleConnection);

// Middleware
app.use(cors());
app.use(bodyParser.json({ limit: "10mb" }));
app.use(bodyParser.urlencoded({ extended: true, limit: "10mb" }));
app.use(express.static(path.join(__dirname, "../client")));
app.use("/uploads", express.static(uploadDir));

// Routes
app.use("/api", authRoutes);
app.use("/api/categories", categoriesRoutes);
app.use("/api/auctions", auctionsRoutes);
app.use("/api", usersRoutes);

// Add this route to your server (e.g., in a test router or directly in app.js)
// WARNING: For testing only – remove or protect before production!

getDB().then(() => {
  seedCategories();
  setInterval(checkAuctionStatus, 10000);
});

server.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}/html`);
});
