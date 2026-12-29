import express from "express";

import {
  getAnalytics,
  getLinkAnalytics,
} from "../controllers/analytics.controller.js";

const router = express.Router();

// Overall dashboard analytics
router.get("/", getAnalytics);

// Analytics for one specific link
router.get("/link/:linkId", getLinkAnalytics);

export default router;