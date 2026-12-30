import dotenv from "dotenv";
import pg from "pg";

dotenv.config({
  path: new URL("../../.env", import.meta.url),
});

const requiredVariables = ["DB_HOST", "DB_PORT", "DB_NAME", "DB_USER", "DB_PASSWORD"];
const missingVariables = requiredVariables.filter((name) =>
  name === "DB_PASSWORD"
    ? process.env[name] === undefined || process.env[name] === ""
    : !process.env[name]?.trim()
);

if (missingVariables.length > 0) {
  throw new Error(`Missing required database environment variables: ${missingVariables.join(", ")}`);
}

const databasePort = Number(process.env.DB_PORT);
if (!Number.isInteger(databasePort) || databasePort < 1 || databasePort > 65535) {
  throw new Error("DB_PORT must be an integer between 1 and 65535");
}

const { Pool } = pg;

// Keep the local PostgreSQL pool bounded and fail promptly when the database
// is unavailable instead of allowing requests to wait indefinitely.
export const pool = new Pool({
  host: process.env.DB_HOST,
  port: databasePort,
  database: process.env.DB_NAME,
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  max: 10,
  idleTimeoutMillis: 30_000,
  connectionTimeoutMillis: 5_000,
});

// Check database connection
pool.on("connect", () => {
  console.log("Connected to PostgreSQL!");
});

pool.on("error", (error) => {
  console.error("Unexpected PostgreSQL error:", error.message);
});
