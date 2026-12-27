import { pool } from "../config/db.js";

const ALLOWED_RANGES = ["today", "7d", "30d", "90d", "all"];
const DATE_CONDITIONS = {
  today: `c.clicked_at >= ((NOW() AT TIME ZONE 'Asia/Kolkata')::date AT TIME ZONE 'Asia/Kolkata')`,
  "7d": `c.clicked_at >= (((NOW() AT TIME ZONE 'Asia/Kolkata')::date - 6) AT TIME ZONE 'Asia/Kolkata')`,
  "30d": `c.clicked_at >= (((NOW() AT TIME ZONE 'Asia/Kolkata')::date - 29) AT TIME ZONE 'Asia/Kolkata')`,
  "90d": `c.clicked_at >= (((NOW() AT TIME ZONE 'Asia/Kolkata')::date - 89) AT TIME ZONE 'Asia/Kolkata')`,
  all: "TRUE",
};
const DAILY_STARTS = {
  today: `(NOW() AT TIME ZONE 'Asia/Kolkata')::date`,
  "7d": `(NOW() AT TIME ZONE 'Asia/Kolkata')::date - 6`,
  "30d": `(NOW() AT TIME ZONE 'Asia/Kolkata')::date - 29`,
  "90d": `(NOW() AT TIME ZONE 'Asia/Kolkata')::date - 89`,
  all: `COALESCE((SELECT MIN((clicked_at AT TIME ZONE 'Asia/Kolkata')::date) FROM clicks),
    (NOW() AT TIME ZONE 'Asia/Kolkata')::date)`,
};

export async function getAnalytics(req, res) {
  try {
    const range = req.query.range || "7d";
    if (!ALLOWED_RANGES.includes(range)) {
      return res.status(400).json({ success: false, message: "Invalid date filter. Use today, 7d, 30d, 90d or all." });
    }
    const condition = DATE_CONDITIONS[range];
    const queries = [
      `SELECT COUNT(*)::int AS total_clicks, COUNT(DISTINCT c.visitor_hash)::int AS unique_visitors FROM clicks c WHERE ${condition}`,
      `SELECT COALESCE(c.device, 'Unknown') AS device, COUNT(*)::int AS clicks FROM clicks c WHERE ${condition} GROUP BY 1 ORDER BY clicks DESC`,
      `SELECT COALESCE(c.browser, 'Unknown') AS browser, COUNT(*)::int AS clicks FROM clicks c WHERE ${condition} GROUP BY 1 ORDER BY clicks DESC`,
      `SELECT days.day::date AS date, COUNT(c.id)::int AS clicks
       FROM generate_series(${DAILY_STARTS[range]}, (NOW() AT TIME ZONE 'Asia/Kolkata')::date, INTERVAL '1 day') AS days(day)
       LEFT JOIN clicks c ON (c.clicked_at AT TIME ZONE 'Asia/Kolkata')::date = days.day::date AND ${condition}
       GROUP BY days.day ORDER BY days.day`,
      `SELECT l.id, l.original_url, l.short_code, COUNT(c.id)::int AS clicks FROM links l
       INNER JOIN clicks c ON l.id = c.link_id AND ${condition}
       GROUP BY l.id ORDER BY clicks DESC LIMIT 5`,
      `SELECT COALESCE(c.country, 'Unknown') AS country, COUNT(*)::int AS clicks,
       COUNT(DISTINCT c.visitor_hash)::int AS unique_visitors FROM clicks c WHERE ${condition}
       GROUP BY 1 ORDER BY clicks DESC`,
    ];
    const [summary, devices, browsers, dailyClicks, topLinks, countries] =
      await Promise.all(queries.map((query) => pool.query(query)));
    return res.status(200).json({
      success: true, filter: range,
      data: {
        summary: summary.rows[0], devices: devices.rows, browsers: browsers.rows,
        dailyClicks: dailyClicks.rows, topLinks: topLinks.rows, countries: countries.rows,
      },
    });
  } catch (error) {
    console.error("Analytics error:", error.message);
    return res.status(500).json({ success: false, message: "Failed to fetch analytics" });
  }
}

export async function getLinkAnalytics(req, res) {
  try {
    const { linkId } = req.params;
    if (!/^\d+$/.test(linkId)) return res.status(400).json({ success: false, message: "Invalid link ID" });
    const link = await pool.query(
      "SELECT id, original_url, short_code, created_at FROM links WHERE id = $1", [linkId]
    );
    if (link.rows.length === 0) return res.status(404).json({ success: false, message: "Link not found" });
    const queries = [
      "SELECT COUNT(*)::int AS total_clicks, COUNT(DISTINCT visitor_hash)::int AS unique_visitors FROM clicks WHERE link_id = $1",
      "SELECT COALESCE(device, 'Unknown') AS device, COUNT(*)::int AS clicks FROM clicks WHERE link_id = $1 GROUP BY 1 ORDER BY clicks DESC",
      "SELECT COALESCE(browser, 'Unknown') AS browser, COUNT(*)::int AS clicks FROM clicks WHERE link_id = $1 GROUP BY 1 ORDER BY clicks DESC",
      "SELECT COALESCE(country, 'Unknown') AS country, COUNT(*)::int AS clicks, COUNT(DISTINCT visitor_hash)::int AS unique_visitors FROM clicks WHERE link_id = $1 GROUP BY 1 ORDER BY clicks DESC",
      `SELECT days.day::date AS date, COUNT(c.id)::int AS clicks
       FROM generate_series((NOW() AT TIME ZONE 'Asia/Kolkata')::date - 6,
       (NOW() AT TIME ZONE 'Asia/Kolkata')::date, INTERVAL '1 day') AS days(day)
       LEFT JOIN clicks c ON (c.clicked_at AT TIME ZONE 'Asia/Kolkata')::date = days.day::date AND c.link_id = $1
       GROUP BY days.day ORDER BY days.day`,
    ];
    const [summary, devices, browsers, countries, dailyClicks] = await Promise.all(
      queries.map((query) => pool.query(query, [linkId]))
    );
    return res.status(200).json({
      success: true,
      data: { link: link.rows[0], summary: summary.rows[0], devices: devices.rows,
        browsers: browsers.rows, countries: countries.rows, dailyClicks: dailyClicks.rows },
    });
  } catch (error) {
    console.error("Individual link analytics error:", error.message);
    return res.status(500).json({ success: false, message: "Failed to fetch individual link analytics" });
  }
}
