
import dotenv from "dotenv";
import express from "express";
import cors from "cors";

dotenv.config({
  path: new URL("../.env", import.meta.url),
});

import { pool } from "./config/db.js";
import { redirectLink } from "./controllers/redirect.controller.js";

import linksRouter from "./routes/links.routes.js";
import analyticsRouter from "./routes/analytics.routes.js";

const app = express();

// Middleware
const allowedOrigins = (process.env.CORS_ORIGIN || "http://localhost:5173,http://localhost:5174")
  .split(",")
  .map((origin) => origin.trim())
  .filter(Boolean)
  .map((origin) => {
    let parsedOrigin;
    try {
      parsedOrigin = new URL(origin);
    } catch {
      throw new Error("CORS_ORIGIN must contain valid local frontend origins");
    }

    const localHosts = ["localhost", "127.0.0.1", "[::1]", "::1"];
    if (
      !["http:", "https:"].includes(parsedOrigin.protocol) ||
      !localHosts.includes(parsedOrigin.hostname) ||
      parsedOrigin.origin !== origin.replace(/\/$/, "")
    ) {
      throw new Error("CORS_ORIGIN must contain valid local frontend origins");
    }

    return parsedOrigin.origin;
  });

app.use(cors({
  origin(origin, callback) {
    if (!origin) return callback(null, true);
    if (allowedOrigins.includes(origin)) return callback(null, true);
    return callback(new Error("Origin is not allowed by CORS"));
  },
}));
app.use(express.json({ limit: "100kb" }));
app.disable("x-powered-by");
app.use((_req, res, next) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  res.setHeader("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
  return next();
});

// Health check
app.get("/api/health", (req, res) => {
  res.json({
    success: true,
    message: "Link Shortener API is running!",
  });
});

// Database connection test
app.get("/api/db-test", async (req, res) => {
  try {
    const result = await pool.query(
      "SELECT NOW() AS current_time"
    );

    res.json({
      success: true,
      message: "PostgreSQL connected successfully!",
      databaseTime: result.rows[0].current_time,
    });

  } catch (error) {
    console.error("Database test error:", error.message);

    res.status(500).json({
      success: false,
      message: "Database connection failed",
    });
  }
});

// Link management routes
app.use("/api/links", linksRouter);

// Analytics routes
app.use("/api/analytics", analyticsRouter);

// Short URL redirection
app.get("/:shortCode", redirectLink);

// Start server
const PORT = Number(process.env.PORT || 5000);
if (!Number.isInteger(PORT) || PORT < 1 || PORT > 65535) {
  throw new Error("PORT must be an integer between 1 and 65535");
}
const HOST = "127.0.0.1";

app.use((error, _req, res, next) => {
  if (res.headersSent) return next(error);

  if (error?.type === "entity.too.large") {
    return res.status(413).json({
      success: false,
      message: "Request body is too large",
    });
  }

  if (error instanceof SyntaxError && error.status === 400 && "body" in error) {
    return res.status(400).json({
      success: false,
      message: "Request body must contain valid JSON",
    });
  }

  if (error?.message === "Origin is not allowed by CORS") {
    return res.status(403).json({
      success: false,
      message: "Origin is not allowed",
    });
  }

  console.error("Unhandled request error:", error?.message || "Unknown error");
  return res.status(500).json({
    success: false,
    message: "Internal server error",
  });
});

const server = app.listen(PORT, HOST, () => {
  console.log(`Server running at http://${HOST}:${PORT}`);
});

async function shutDown(signal) {
  console.log(`${signal} received. Closing server...`);
  server.close(async () => {
    try {
      await pool.end();
      process.exit(0);
    } catch (error) {
      console.error("Error closing PostgreSQL pool:", error.message);
      process.exit(1);
    }
  });
}

process.on("SIGINT", () => shutDown("SIGINT"));
process.on("SIGTERM", () => shutDown("SIGTERM"));
