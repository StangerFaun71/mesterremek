// db.js

const sqlite3 = require("sqlite3").verbose();
const path = require("path");
const fs = require("fs/promises");

const initDB = async () => {
  const DB_PATH = path.join(__dirname, "auction.db");
  const db = new sqlite3.Database(DB_PATH);
  const schemaPath = path.join(__dirname, "schema.sql");

  const schema = await fs.readFile(schemaPath, "utf8");
  await new Promise((resolve) => db.exec(schema, resolve));

  return db;
};

let dbInstance = null;
const getDB = async () => {
  if (!dbInstance) {
    dbInstance = await initDB();
  }
  return dbInstance;
};

const run = async (sql, params = []) => {
  const db = await getDB();
  return new Promise((resolve, reject) => {
    db.run(sql, params, function (err) {
      if (err) reject(err);
      else resolve({ lastID: this.lastID, changes: this.changes });
    });
  });
};

const get = async (sql, params = []) => {
  const db = await getDB();
  return new Promise((resolve, reject) => {
    db.get(sql, params, (err, result) => {
      if (err) reject(err);
      else resolve(result);
    });
  });
};

const all = async (sql, params = []) => {
  const db = await getDB();
  return new Promise((resolve, reject) => {
    db.all(sql, params, (err, rows) => {
      if (err) reject(err);
      else resolve(rows);
    });
  });
};

module.exports = { run, get, all, getDB };
