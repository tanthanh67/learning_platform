import pkg from "pg";
const { Pool } = pkg;
import { config } from "./env.config.js";

pkg.types.setTypeParser(1082, (value) => value);
pkg.types.setTypeParser(1700, parseFloat);

const pool = new Pool({
  host: config.db.host,
  port: config.db.port,
  user: config.db.user,
  password: config.db.password,
  database: config.db.database,
});

export const connectDB = async () => {
  try {
    const client = await pool.connect();
    console.log("Successfully connected to the PostgreSQL database");
    client.release();
  } catch (error) {
    console.error("Failed to connect to the PostgreSQL database:", error.message);
    process.exit(1);
  }
};

export const query = (text, params) => pool.query(text, params);

export default pool;
