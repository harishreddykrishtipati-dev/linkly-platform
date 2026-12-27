import { pool } from "../config/db.js";
import { createHash, randomUUID } from "crypto";
import geoip from "geoip-lite";

export async function redirectLink(req, res) {
  try {
    const { shortCode } = req.params;
    const result = await pool.query(
      `SELECT id, original_url, expires_at FROM links
       WHERE short_code = $1 OR custom_alias = $1`,
      [shortCode]
    );
    if (result.rows.length === 0) return res.status(404).send("Short link not found");
    const link = result.rows[0];
    if (link.expires_at && new Date(link.expires_at) <= new Date()) {
      return res.status(410).send("This short link has expired");
    }

    const cookies = req.headers.cookie || "";
    const visitorCookie = cookies.split(";").map((cookie) => cookie.trim())
      .find((cookie) => cookie.startsWith("visitor_id="));
    let visitorId = visitorCookie ? visitorCookie.substring("visitor_id=".length) : null;
    if (visitorId) {
      try { visitorId = decodeURIComponent(visitorId); } catch { visitorId = null; }
    }
    if (!visitorId || !/^[0-9a-f-]{36}$/i.test(visitorId)) {
      visitorId = randomUUID();
      const options = [
        `visitor_id=${encodeURIComponent(visitorId)}`,
        "HttpOnly", "SameSite=Lax", "Path=/", "Max-Age=31536000",
      ];
      if (process.env.NODE_ENV === "production") options.push("Secure");
      res.setHeader("Set-Cookie", options.join("; "));
    }

    const visitorHash = createHash("sha256").update(visitorId).digest("hex");
    const userAgent = req.headers["user-agent"] || "";
    let device = "Desktop";
    if (/tablet|ipad/i.test(userAgent)) device = "Tablet";
    else if (/mobile|android|iphone/i.test(userAgent)) device = "Mobile";
    let browser = "Other";
    if (/Edg/i.test(userAgent)) browser = "Edge";
    else if (/Firefox/i.test(userAgent)) browser = "Firefox";
    else if (/Chrome/i.test(userAgent)) browser = "Chrome";
    else if (/Safari/i.test(userAgent)) browser = "Safari";

    const ip = req.ip?.replace(/^::ffff:/, "");
    const country = (ip && geoip.lookup(ip)?.country) || "Unknown";
    await pool.query(
      `INSERT INTO clicks (link_id, visitor_hash, country, device, browser)
       VALUES ($1, $2, $3, $4, $5)`,
      [link.id, visitorHash, country, device, browser]
    );
    return res.redirect(302, link.original_url);
  } catch (error) {
    console.error("Redirect error:", error.message);
    return res.status(500).send("Internal server error");
  }
}
