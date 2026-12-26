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

router.post("/", createLink);
router.get("/", getLinks);
router.put("/:id", updateLink);
router.delete("/:id", deleteLink);

export default router;
