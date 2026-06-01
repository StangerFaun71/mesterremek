// config/constants.js
require("dotenv").config();

module.exports = {
  JWT_SECRET: process.env.JWT_SECRET || "secret",
  PORT: process.env.PORT || 3000,
  JWT_EXPIRES_IN: "12h",
};
