import { pool } from "../config/db.js";
import { nanoid } from "nanoid";

function getShortUrl(link) {
  const parsedBaseUrl = new URL(
    process.env.SHORT_URL_BASE_URL || `http://127.0.0.1:${process.env.PORT || 5000}`
  );
  if (parsedBaseUrl.hostname === "localhost") {
    parsedBaseUrl.hostname = "127.0.0.1";
  }
  const baseUrl = parsedBaseUrl.toString().replace(/\/$/, "");
  return `${baseUrl}/${link.custom_alias || link.short_code}`;
}

// Validate destination URLs
export function isValidLinkId(id) {
  return typeof id === "string" && /^\d+$/.test(id) && Number.isSafeInteger(Number(id)) && Number(id) > 0;
}

export function validateUrl(url) {
  if (typeof url !== "string" || !url.trim()) {
    return null;
  }

  try {
    const parsed = new URL(url.trim());

    if (!["http:", "https:"].includes(parsed.protocol)) {
      return null;
    }

    return parsed.href;
  } catch {
    return null;
  }
}

// Create a new short URL
export async function createLink(req, res) {
  try {
    if (!req.body || typeof req.body !== "object" || Array.isArray(req.body)) {
      return res.status(400).json({
        success: false,
        message: "Request body must be a JSON object",
      });
    }

    const { url, expires_at, custom_alias } = req.body;

    if (!url) {
      return res.status(400).json({
        success: false,
        message: "URL is required",
      });
    }

    const validUrl = validateUrl(url);

    if (!validUrl) {
      return res.status(400).json({
        success: false,
        message: "Please provide a valid HTTP or HTTPS URL",
      });
    }

    if (custom_alias != null && typeof custom_alias !== "string") {
      return res.status(400).json({
        success: false,
        message: "Alias must be a string",
      });
    }

    // Validate optional custom alias
    const alias = custom_alias?.trim() || null;

    if (alias && !/^[a-zA-Z0-9-]{3,30}$/.test(alias)) {
      return res.status(400).json({
        success: false,
        message:
          "Alias must be 3-30 characters using letters, numbers or hyphens",
      });
    }

    // Check whether the alias is already in use
    if (alias) {
      const conflict = await pool.query(
        `SELECT id FROM links
         WHERE custom_alias = $1 OR short_code = $1`,
        [alias]
      );

      if (conflict.rows.length > 0) {
        return res.status(409).json({
          success: false,
          message: "This custom alias is already in use",
        });
      }
    }

    // Validate optional expiration date
    let expiryDate = null;

    if (expires_at !== undefined && expires_at !== null && expires_at !== "") {
      if (typeof expires_at !== "string") {
        return res.status(400).json({
          success: false,
          message: "Invalid expiration date",
        });
      }

      expiryDate = new Date(expires_at);

      if (Number.isNaN(expiryDate.getTime())) {
        return res.status(400).json({
          success: false,
          message: "Invalid expiration date",
        });
      }

      if (expiryDate <= new Date()) {
        return res.status(400).json({
          success: false,
          message: "Expiration date must be in the future",
        });
      }
    }

    // Generate automatic short code
    const shortCode = nanoid(8);

    const result = await pool.query(
      `INSERT INTO links
       (original_url, short_code, custom_alias, expires_at)
       VALUES ($1, $2, $3, $4)
       RETURNING id, original_url, short_code, custom_alias,
                 expires_at, created_at`,
      [validUrl, shortCode, alias, expiryDate]
    );

    const link = result.rows[0];

    return res.status(201).json({
      success: true,
      message: "Short URL created successfully",
      data: {
        ...link,
        short_url: getShortUrl(link),
      },
    });
  } catch (error) {
    if (error.code === "23505") {
      return res.status(409).json({
        success: false,
        message: "A link with that alias or generated code already exists. Please retry.",
      });
    }

    console.error("Create link error:", error.message);

    return res.status(500).json({
      success: false,
      message: "Failed to create link",
    });
  }
}

// Retrieve all short URLs with click counts
export async function getLinks(req, res) {
  try {
    const result = await pool.query(
      `SELECT
         l.id,
         l.original_url,
         l.short_code,
         l.custom_alias,
         l.expires_at,
         l.created_at,
         COUNT(c.id)::int AS clicks
       FROM links l
       LEFT JOIN clicks c ON l.id = c.link_id
       GROUP BY l.id
       ORDER BY l.created_at DESC`
    );

    const links = result.rows.map((link) => ({
      ...link,
      short_url: getShortUrl(link),
    }));

    return res.status(200).json({
      success: true,
      count: links.length,
      data: links,
    });
  } catch (error) {
    console.error("Get links error:", error.message);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch links",
    });
  }
}

// Edit an existing link
export async function updateLink(req, res) {
  try {
    if (!req.body || typeof req.body !== "object" || Array.isArray(req.body)) {
      return res.status(400).json({
        success: false,
        message: "Request body must be a JSON object",
      });
    }

    const { id } = req.params;
    const { url, custom_alias, expires_at } = req.body;

    if (!isValidLinkId(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid link ID",
      });
    }

    if (!url) {
      return res.status(400).json({
        success: false,
        message: "Destination URL is required",
      });
    }

    const validUrl = validateUrl(url);

    if (!validUrl) {
      return res.status(400).json({
        success: false,
        message: "Please provide a valid HTTP or HTTPS URL",
      });
    }

    if (custom_alias != null && typeof custom_alias !== "string") {
      return res.status(400).json({
        success: false,
        message: "Alias must be a string",
      });
    }

    // Validate custom alias
    const alias = custom_alias?.trim() || null;

    if (alias && !/^[a-zA-Z0-9-]{3,30}$/.test(alias)) {
      return res.status(400).json({
        success: false,
        message:
          "Alias must be 3-30 characters using letters, numbers or hyphens",
      });
    }

    // Validate expiration date
    let expiryDate = null;

    if (expires_at !== undefined && expires_at !== null && expires_at !== "") {
      if (typeof expires_at !== "string") {
        return res.status(400).json({
          success: false,
          message: "Invalid expiration date",
        });
      }

      expiryDate = new Date(expires_at);

      if (Number.isNaN(expiryDate.getTime())) {
        return res.status(400).json({
          success: false,
          message: "Invalid expiration date",
        });
      }

      if (expiryDate <= new Date()) {
        return res.status(400).json({
          success: false,
          message: "Expiration date must be in the future",
        });
      }
    }

    // Check whether link exists
    const existingLink = await pool.query(
      "SELECT id FROM links WHERE id = $1",
      [id]
    );

    if (existingLink.rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: "Link not found",
      });
    }

    // Prevent aliases from conflicting with another alias or short code
    if (alias) {
      const conflict = await pool.query(
        `SELECT id FROM links
         WHERE (custom_alias = $1 OR short_code = $1)
         AND id <> $2`,
        [alias, id]
      );

      if (conflict.rows.length > 0) {
        return res.status(409).json({
          success: false,
          message: "This custom alias is already in use",
        });
      }
    }

    // Update link without changing its short code or click history
    const result = await pool.query(
      `UPDATE links
       SET original_url = $1,
           custom_alias = $2,
           expires_at = $3
       WHERE id = $4
       RETURNING id, original_url, short_code, custom_alias,
                 expires_at, created_at`,
      [validUrl, alias, expiryDate, id]
    );

    const link = result.rows[0];

    return res.status(200).json({
      success: true,
      message: "Link updated successfully",
      data: {
        ...link,
        short_url: getShortUrl(link),
      },
    });
  } catch (error) {
    if (error.code === "23505") {
      return res.status(409).json({
        success: false,
        message: "A link with that alias already exists",
      });
    }

    console.error("Update link error:", error.message);

    return res.status(500).json({
      success: false,
      message: "Failed to update link",
    });
  }
}

// Delete a link and its associated click records
export async function deleteLink(req, res) {
  const { id } = req.params;

  if (!isValidLinkId(id)) {
    return res.status(400).json({
      success: false,
      message: "Invalid link ID",
    });
  }

  let client;
  let transactionStarted = false;

  try {
    client = await pool.connect();

    await client.query("BEGIN");
    transactionStarted = true;

    const existingLink = await client.query(
      "SELECT id FROM links WHERE id = $1 FOR UPDATE",
      [id]
    );

    if (existingLink.rows.length === 0) {
      await client.query("ROLLBACK");
      transactionStarted = false;

      return res.status(404).json({
        success: false,
        message: "Link not found",
      });
    }

    await client.query(
      "DELETE FROM clicks WHERE link_id = $1",
      [id]
    );

    await client.query(
      "DELETE FROM links WHERE id = $1",
      [id]
    );

    await client.query("COMMIT");
    transactionStarted = false;

    return res.status(200).json({
      success: true,
      message: "Link and its click records deleted successfully",
    });
  } catch (error) {
    if (client && transactionStarted) {
      try {
        await client.query("ROLLBACK");
      } catch (rollbackError) {
        console.error("Delete link rollback error:", rollbackError.message);
      }
    }

    console.error("Delete link error:", error.message);

    return res.status(500).json({
      success: false,
      message: "Failed to delete link",
    });
  } finally {
    client?.release();
  }
}