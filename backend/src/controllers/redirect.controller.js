
import { pool } from "../config/db.js";
import { createHash, randomUUID } from "crypto";
import geoip from "geoip-lite";

// Redirect short URL and track visitor activity
export async function redirectLink(req, res) {
  try {
    const { shortCode } = req.params;

    // Find link using either short code or custom alias
    const result = await pool.query(
      `SELECT id, original_url, expires_at
       FROM links
       WHERE short_code = $1 OR custom_alias = $1`,
      [shortCode]
    );

    if (result.rows.length === 0) {
      return res.status(404).send("Short link not found");
    }

    const link = result.rows[0];

    // Check whether the link has expired
    if (
      link.expires_at &&
      new Date(link.expires_at) <= new Date()
    ) {
      return res.status(410).send("This short link has expired");
    }

    // Read existing browser visitor ID from cookie
    const cookies = req.headers.cookie || "";

    const visitorCookie = cookies
      .split(";")
      .map((cookie) => cookie.trim())
      .find((cookie) => cookie.startsWith("visitor_id="));

    let visitorId;

    if (visitorCookie) {
      visitorId = visitorCookie.substring("visitor_id=".length);

      try {
        visitorId = decodeURIComponent(visitorId);
      } catch {
        visitorId = null;
      }
    }

    // Generate a new visitor ID if one does not exist
    if (!visitorId || !/^[0-9a-f-]{36}$/i.test(visitorId)) {
      visitorId = randomUUID();

      const cookieOptions = [
        `visitor_id=${encodeURIComponent(visitorId)}`,
        "HttpOnly",
        "SameSite=Lax",
        "Path=/",
        "Max-Age=31536000",
      ];

      if (process.env.NODE_ENV === "production") {
        cookieOptions.push("Secure");
      }

      res.setHeader("Set-Cookie", cookieOptions.join("; "));
    }

    // Hash visitor ID before storing it
    const visitorHash = createHash("sha256")
      .update(visitorId)
      .digest("hex");

    // Get browser information
    const userAgent = req.headers["user-agent"] || "";

    // Detect device
    let device = "Desktop";

    if (/tablet|ipad/i.test(userAgent)) {
      device = "Tablet";
    } else if (/mobile|android|iphone/i.test(userAgent)) {
      device = "Mobile";
    }

    // Detect browser
    let browser = "Other";

    if (/Edg/i.test(userAgent)) {
      browser = "Edge";
    } else if (/Firefox/i.test(userAgent)) {
      browser = "Firefox";
    } else if (/Chrome/i.test(userAgent)) {
      browser = "Chrome";
    } else if (/Safari/i.test(userAgent)) {
      browser = "Safari";
    }

    // Get visitor IP address
    const ip = req.ip?.replace(/^::ffff:/, "");

    // Detect visitor country using IP geolocation
    const geoData = ip ? geoip.lookup(ip) : null;
    const country = geoData?.country || "Unknown";

    // Save click information in PostgreSQL
    await pool.query(
      `INSERT INTO clicks
       (link_id, visitor_hash, country, device, browser)
       VALUES ($1, $2, $3, $4, $5)`,
      [link.id, visitorHash, country, device, browser]
    );

    // Redirect to original destination
    return res.redirect(302, link.original_url);

  } catch (error) {
    console.error("Redirect error:", error.message);

    return res.status(500).send("Internal server error");
  }
}
