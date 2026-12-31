
import { pool } from "../config/db.js";
import { isValidLinkId } from "./links.controller.js";

const ALLOWED_ANALYTICS_RANGES = new Set(["today", "7d", "30d", "90d", "all"]);

export function isValidAnalyticsRange(range) {
  return typeof range === "string" && ALLOWED_ANALYTICS_RANGES.has(range);
}

// Get complete analytics data with date filters
export async function getAnalytics(req, res) {
  try {
    const range = req.query.range || "7d";

    if (!isValidAnalyticsRange(range)) {
      return res.status(400).json({
        success: false,
        message: "Invalid date filter. Use today, 7d, 30d, 90d or all.",
      });
    }

    // Date conditions use India Standard Time
    const dateConditions = {
      today: `
        c.clicked_at >= (
          (NOW() AT TIME ZONE 'Asia/Kolkata')::date
          AT TIME ZONE 'Asia/Kolkata'
        )
      `,
      "7d": `
        c.clicked_at >= (
          ((NOW() AT TIME ZONE 'Asia/Kolkata')::date - 6)
          AT TIME ZONE 'Asia/Kolkata'
        )
      `,
      "30d": `
        c.clicked_at >= (
          ((NOW() AT TIME ZONE 'Asia/Kolkata')::date - 29)
          AT TIME ZONE 'Asia/Kolkata'
        )
      `,
      "90d": `
        c.clicked_at >= (
          ((NOW() AT TIME ZONE 'Asia/Kolkata')::date - 89)
          AT TIME ZONE 'Asia/Kolkata'
        )
      `,
      all: "TRUE",
    };

    const dateCondition = dateConditions[range];

    // 1. Summary
    const summaryQuery = `
      SELECT
        COUNT(*)::int AS total_clicks,
        COUNT(DISTINCT c.visitor_hash)::int AS unique_visitors
      FROM clicks c
      WHERE ${dateCondition}
    `;

    // 2. Device breakdown
    const deviceQuery = `
      SELECT
        COALESCE(c.device, 'Unknown') AS device,
        COUNT(*)::int AS clicks
      FROM clicks c
      WHERE ${dateCondition}
      GROUP BY COALESCE(c.device, 'Unknown')
      ORDER BY clicks DESC
    `;

    // 3. Browser breakdown
    const browserQuery = `
      SELECT
        COALESCE(c.browser, 'Unknown') AS browser,
        COUNT(*)::int AS clicks
      FROM clicks c
      WHERE ${dateCondition}
      GROUP BY COALESCE(c.browser, 'Unknown')
      ORDER BY clicks DESC
    `;

    // 4. Daily clicks
    const dailyStartExpressions = {
      today: `
        (NOW() AT TIME ZONE 'Asia/Kolkata')::date
      `,
      "7d": `
        (NOW() AT TIME ZONE 'Asia/Kolkata')::date - 6
      `,
      "30d": `
        (NOW() AT TIME ZONE 'Asia/Kolkata')::date - 29
      `,
      "90d": `
        (NOW() AT TIME ZONE 'Asia/Kolkata')::date - 89
      `,
      all: `
        COALESCE(
          (SELECT MIN((clicked_at AT TIME ZONE 'Asia/Kolkata')::date)
           FROM clicks),
          (NOW() AT TIME ZONE 'Asia/Kolkata')::date
        )
      `,
    };

    const dailyQuery = `
      SELECT
        days.day::date AS date,
        COUNT(c.id)::int AS clicks
      FROM generate_series(
        ${dailyStartExpressions[range]},
        (NOW() AT TIME ZONE 'Asia/Kolkata')::date,
        INTERVAL '1 day'
      ) AS days(day)
      LEFT JOIN clicks c
        ON (c.clicked_at AT TIME ZONE 'Asia/Kolkata')::date = days.day::date
        AND ${dateCondition}
      GROUP BY days.day
      ORDER BY days.day
    `;

    // 5. Top 5 links
    const topLinksQuery = `
      SELECT
        l.id,
        l.original_url,
        l.short_code,
        COUNT(c.id)::int AS clicks
      FROM links l
      INNER JOIN clicks c
        ON l.id = c.link_id
        AND ${dateCondition}
      GROUP BY l.id
      ORDER BY clicks DESC
      LIMIT 5
    `;

    // 6. Country breakdown
    const countryQuery = `
      SELECT
        COALESCE(c.country, 'Unknown') AS country,
        COUNT(*)::int AS clicks,
        COUNT(DISTINCT c.visitor_hash)::int AS unique_visitors
      FROM clicks c
      WHERE ${dateCondition}
      GROUP BY COALESCE(c.country, 'Unknown')
      ORDER BY clicks DESC
    `;

    const [
      summaryResult,
      deviceResult,
      browserResult,
      dailyResult,
      topLinksResult,
      countryResult,
    ] = await Promise.all([
      pool.query(summaryQuery),
      pool.query(deviceQuery),
      pool.query(browserQuery),
      pool.query(dailyQuery),
      pool.query(topLinksQuery),
      pool.query(countryQuery),
    ]);

    return res.status(200).json({
      success: true,
      filter: range,
      data: {
        summary: summaryResult.rows[0],
        devices: deviceResult.rows,
        browsers: browserResult.rows,
        dailyClicks: dailyResult.rows,
        topLinks: topLinksResult.rows,
        countries: countryResult.rows,
      },
    });

  } catch (error) {
    console.error("Analytics error:", error.message);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch analytics",
    });
  }
}

// Get analytics for one specific short link
export async function getLinkAnalytics(req, res) {
  try {
    const { linkId } = req.params;

    if (!isValidLinkId(linkId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid link ID",
      });
    }

    // Find the requested link
    const linkResult = await pool.query(
      `SELECT id, original_url, short_code, created_at
       FROM links
       WHERE id = $1`,
      [linkId]
    );

    if (linkResult.rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: "Link not found",
      });
    }

    // 1. Summary
    const summaryQuery = `
      SELECT
        COUNT(*)::int AS total_clicks,
        COUNT(DISTINCT visitor_hash)::int AS unique_visitors
      FROM clicks
      WHERE link_id = $1
    `;

    // 2. Device breakdown
    const deviceQuery = `
      SELECT
        COALESCE(device, 'Unknown') AS device,
        COUNT(*)::int AS clicks
      FROM clicks
      WHERE link_id = $1
      GROUP BY COALESCE(device, 'Unknown')
      ORDER BY clicks DESC
    `;

    // 3. Browser breakdown
    const browserQuery = `
      SELECT
        COALESCE(browser, 'Unknown') AS browser,
        COUNT(*)::int AS clicks
      FROM clicks
      WHERE link_id = $1
      GROUP BY COALESCE(browser, 'Unknown')
      ORDER BY clicks DESC
    `;

    // 4. Country breakdown
    const countryQuery = `
      SELECT
        COALESCE(country, 'Unknown') AS country,
        COUNT(*)::int AS clicks,
        COUNT(DISTINCT visitor_hash)::int AS unique_visitors
      FROM clicks
      WHERE link_id = $1
      GROUP BY COALESCE(country, 'Unknown')
      ORDER BY clicks DESC
    `;

    // 5. Daily clicks for the last 7 days (IST)
    const dailyQuery = `
      SELECT
        days.day::date AS date,
        COUNT(c.id)::int AS clicks
      FROM generate_series(
        (NOW() AT TIME ZONE 'Asia/Kolkata')::date - 6,
        (NOW() AT TIME ZONE 'Asia/Kolkata')::date,
        INTERVAL '1 day'
      ) AS days(day)
      LEFT JOIN clicks c
        ON (c.clicked_at AT TIME ZONE 'Asia/Kolkata')::date = days.day::date
        AND c.link_id = $1
      GROUP BY days.day
      ORDER BY days.day
    `;

    const [
      summaryResult,
      deviceResult,
      browserResult,
      countryResult,
      dailyResult,
    ] = await Promise.all([
      pool.query(summaryQuery, [linkId]),
      pool.query(deviceQuery, [linkId]),
      pool.query(browserQuery, [linkId]),
      pool.query(countryQuery, [linkId]),
      pool.query(dailyQuery, [linkId]),
    ]);

    return res.status(200).json({
      success: true,
      data: {
        link: linkResult.rows[0],
        summary: summaryResult.rows[0],
        devices: deviceResult.rows,
        browsers: browserResult.rows,
        countries: countryResult.rows,
        dailyClicks: dailyResult.rows,
      },
    });

  } catch (error) {
    console.error("Individual link analytics error:", error.message);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch individual link analytics",
    });
  }
}
