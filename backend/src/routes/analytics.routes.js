import express from "express";
import { getAnalytics, getLinkAnalytics } from "../controllers/analytics.controller.js";

const router = express.Router();
router.get("/", getAnalytics);
router.get("/link/:linkId", getLinkAnalytics);

export default router;
