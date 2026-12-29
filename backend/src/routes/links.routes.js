
import express from "express";
import { createRateLimiter } from "../middleware/rateLimit.js";

import {
  createLink,
  getLinks,
  updateLink,
  deleteLink,
} from "../controllers/links.controller.js";

const router = express.Router();
const writeRateLimit = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  maxRequests: 60,
});

router.use((req, res, next) => {
  if (["POST", "PUT", "DELETE"].includes(req.method)) {
    return writeRateLimit(req, res, next);
  }
  return next();
});

// Create a short URL
router.post("/", createLink);

// Retrieve all short URLs
router.get("/", getLinks);

// Edit an existing short URL
router.put("/:id", updateLink);

// Delete a short URL
router.delete("/:id", deleteLink);

export default router;
