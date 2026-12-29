import dotenv from "dotenv";
import { pool } from "../src/config/db.js";
import { createHash, randomBytes, randomUUID } from "crypto";

dotenv.config({
  path: new URL("../.env", import.meta.url),
});

const baseUrl = process.env.SHORT_URL_BASE_URL || "http://127.0.0.1:5000";
const parsedBaseUrl = new URL(baseUrl);
if (parsedBaseUrl.hostname === "localhost") {
  parsedBaseUrl.hostname = "127.0.0.1";
}
const apiUrl = parsedBaseUrl.toString().replace(/\/$/, "");
const alias = `verify-${randomBytes(11).toString("hex")}`;
const destination = "https://example.com/linkly-verification";
const expiresAt = new Date(Date.now() + 10 * 60 * 1000).toISOString();
const visitorId = randomUUID();
const visitorHash = createHash("sha256").update(visitorId).digest("hex");

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

function isValidLinkId(value) {
  return (
    (typeof value === "number" && Number.isSafeInteger(value) && value > 0) ||
    (typeof value === "string" && /^\d+$/.test(value))
  );
}

async function request(path, options = {}, onResponse) {
  const response = await fetch(`${apiUrl}${path}`, options);
  onResponse?.(response);
  const contentType = response.headers.get("content-type") || "";
  const body = contentType.includes("application/json")
    ? await response.json()
    : await response.text();
  return { response, body };
}

let linkId = null;
let createAttempted = false;
let createResponseStatus = null;
const cleanupFailures = [];

async function attemptCleanup(label, operation) {
  try {
    await operation();
  } catch {
    cleanupFailures.push(label);
    console.error(`Live verification cleanup failed during ${label}; error details omitted.`);
  }
}

try {
  const health = await request("/api/health");
  assert(health.response.status === 200 && health.body.success, "Health endpoint failed");

  const dbTest = await request("/api/db-test");
  assert(dbTest.response.status === 200 && dbTest.body.success, "Database endpoint failed");

  const schemaTables = await pool.query(
    `SELECT table_name
       FROM information_schema.tables
      WHERE table_schema = current_schema()
      ORDER BY table_name`
  );
  const tableNames = schemaTables.rows.map((row) => row.table_name);
  assert(tableNames.includes("links") && tableNames.includes("clicks"), "links/clicks tables missing");

  const schemaColumns = await pool.query(
    `SELECT table_name, column_name, data_type, is_nullable
       FROM information_schema.columns
      WHERE table_schema = current_schema()
        AND table_name IN ('links', 'clicks')
      ORDER BY table_name, ordinal_position`
  );

  const clickedAt = await pool.query(
    `SELECT data_type, udt_name
       FROM information_schema.columns
      WHERE table_schema = current_schema()
        AND table_name = 'clicks'
        AND column_name = 'clicked_at'`
  );
  assert(clickedAt.rows.length === 1, "clicks.clicked_at column missing");
  assert(clickedAt.rows[0].udt_name === "timestamptz", "clicks.clicked_at is not timestamptz");

  const timezone = await pool.query(
    `SELECT
       ((NOW() AT TIME ZONE 'Asia/Kolkata')::date) AS ist_date,
       ((NOW() AT TIME ZONE 'Asia/Kolkata')::date)
         AT TIME ZONE 'Asia/Kolkata' AS ist_midnight,
       (((NOW() AT TIME ZONE 'Asia/Kolkata')::date + 1)
         AT TIME ZONE 'Asia/Kolkata') AS next_ist_midnight,
       NOW() >= (
         ((NOW() AT TIME ZONE 'Asia/Kolkata')::date)
         AT TIME ZONE 'Asia/Kolkata'
       )
       AND NOW() < (
         (((NOW() AT TIME ZONE 'Asia/Kolkata')::date + 1)
         AT TIME ZONE 'Asia/Kolkata')
       ) AS within_ist_day`
  );
  assert(timezone.rows.length === 1, "Asia/Kolkata timezone query failed");
  assert(timezone.rows[0].within_ist_day, "IST day boundary calculation failed");

  const aliasCheck = await pool.query(
    "SELECT id FROM links WHERE custom_alias = $1 OR short_code = $1",
    [alias]
  );
  assert(aliasCheck.rows.length === 0, "Temporary verification alias is already in use");

  createAttempted = true;
  const create = await request("/api/links", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      url: destination,
      custom_alias: alias,
      expires_at: expiresAt,
    }),
  }, (response) => {
    createResponseStatus = response.status;
  });
  const createdId = create.body?.data?.id;
  if (isValidLinkId(createdId)) {
    linkId = createdId;
  }
  assert(create.response.status === 201 && create.body?.success && linkId !== null, `Link creation failed: ${create.body?.message || ""}`);

  const duplicate = await request("/api/links", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      url: destination,
      custom_alias: alias,
    }),
  });
  assert(duplicate.response.status === 409, "Duplicate custom alias was not rejected");

  const list = await request("/api/links");
  assert(list.response.status === 200 && list.body.data.some((link) => link.id === linkId), "Created link missing from list");

  const beforeRedirect = await pool.query(
    "SELECT COUNT(*)::int AS count FROM clicks WHERE link_id = $1",
    [linkId]
  );

  const redirect = await request(`/${alias}`, {
    redirect: "manual",
    headers: {
      "User-Agent": "Mozilla/5.0 Chrome/120.0 Safari/537.36",
      Cookie: `visitor_id=${visitorId}`,
    },
  });
  assert(redirect.response.status === 302, `Redirect failed: ${redirect.response.status}`);

  const afterRedirect = await pool.query(
    "SELECT COUNT(*)::int AS count FROM clicks WHERE link_id = $1",
    [linkId]
  );
  assert(afterRedirect.rows[0].count === beforeRedirect.rows[0].count + 1, "Redirect did not add one click");

  await pool.query(
    "UPDATE links SET expires_at = NOW() - INTERVAL '1 minute' WHERE id = $1",
    [linkId]
  );

  const expired = await request(`/${alias}`, { redirect: "manual" });
  assert(expired.response.status === 410, `Expired redirect status was ${expired.response.status}`);

  const afterExpiredRedirect = await pool.query(
    "SELECT COUNT(*)::int AS count FROM clicks WHERE link_id = $1",
    [linkId]
  );
  assert(
    afterExpiredRedirect.rows[0].count === afterRedirect.rows[0].count,
    "Expired redirect recorded a click"
  );

  const restore = await request(`/api/links/${linkId}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      url: destination,
      custom_alias: alias,
      expires_at: null,
    }),
  });
  assert(restore.response.status === 200 && restore.body.success, "Expiration restoration failed");

  const restored = await pool.query(
    "SELECT expires_at FROM links WHERE id = $1",
    [linkId]
  );
  assert(restored.rows[0].expires_at === null, "Expiration was not cleared");

  const restoredRedirect = await request(`/${alias}`, {
    redirect: "manual",
    headers: {
      "User-Agent": "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1",
      Cookie: `visitor_id=${visitorId}`,
    },
  });
  assert(restoredRedirect.response.status === 302, "Restored link did not redirect");

  const repeatedVisitor = await pool.query(
    `SELECT COUNT(*)::int AS clicks,
            COUNT(DISTINCT visitor_hash)::int AS unique_visitors
       FROM clicks
      WHERE link_id = $1
        AND visitor_hash = $2`,
    [linkId, visitorHash]
  );
  assert(repeatedVisitor.rows[0].clicks === 2, "Repeated visitor did not create two clicks");
  assert(repeatedVisitor.rows[0].unique_visitors === 1, "Repeated visitor was counted more than once");

  const analytics = await request("/api/analytics?range=7d");
  assert(analytics.response.status === 200 && analytics.body.success, "Global analytics failed");
  assert(analytics.body.data.dailyClicks.length > 0, "Global daily clicks returned no dates");
  assert(Array.isArray(analytics.body.data.topLinks), "Global top links data is missing");
  assert(
    analytics.body.data.devices.some((item) => item.device === "Desktop") &&
      analytics.body.data.devices.some((item) => item.device === "Mobile"),
    "Global device analytics did not include both test devices"
  );
  assert(
    analytics.body.data.browsers.some((item) => item.browser === "Chrome") &&
      analytics.body.data.browsers.some((item) => item.browser === "Safari"),
    "Global browser analytics did not include both test browsers"
  );
  assert(analytics.body.data.countries.length > 0, "Global country analytics returned no data");

  const linkAnalytics = await request(`/api/analytics/link/${linkId}`);
  assert(linkAnalytics.response.status === 200 && linkAnalytics.body.success, "Individual link analytics failed");
  assert(linkAnalytics.body.data.summary.total_clicks >= 2, "Individual analytics click count is not preserved");
  const expectedUniqueVisitors = await pool.query(
    "SELECT COUNT(DISTINCT visitor_hash)::int AS count FROM clicks WHERE link_id = $1",
    [linkId]
  );
  assert(
    linkAnalytics.body.data.summary.unique_visitors === expectedUniqueVisitors.rows[0].count,
    "Individual analytics unique visitor count does not match stored click records"
  );
  assert(
    linkAnalytics.body.data.devices.some((item) => item.device === "Desktop") &&
      linkAnalytics.body.data.devices.some((item) => item.device === "Mobile"),
    "Device analytics did not include both test devices"
  );
  assert(
    linkAnalytics.body.data.browsers.some((item) => item.browser === "Chrome") &&
      linkAnalytics.body.data.browsers.some((item) => item.browser === "Safari"),
    "Browser analytics did not include both test browsers"
  );
  assert(linkAnalytics.body.data.countries.length > 0, "Country analytics returned no data");

  for (const range of ["today", "7d", "30d", "90d", "all"]) {
    const filteredAnalytics = await request(`/api/analytics?range=${range}`);
    assert(
      filteredAnalytics.response.status === 200 &&
        filteredAnalytics.body.success &&
        filteredAnalytics.body.filter === range,
      `Global analytics failed for ${range}`
    );
    if (range === "today" || range === "all") {
      assert(
        Number(filteredAnalytics.body.data.summary.total_clicks) >= 2,
        `${range} analytics did not include the test clicks`
      );
    }
  }

  console.log(JSON.stringify({
    passed: true,
    health: true,
    database: true,
    schemaTables: tableNames,
    schemaColumns: schemaColumns.rows,
    clickedAtType: clickedAt.rows[0].udt_name,
    istDate: timezone.rows[0].ist_date,
    linkCreation: true,
    redirect: true,
    clickTracking: true,
    repeatedVisitor: true,
    uniqueVisitorDeduplication: true,
    deviceAnalytics: true,
    browserAnalytics: true,
    countryAnalytics: true,
    dateFilters: true,
    expiration: true,
    restoration: true,
    globalAnalytics: true,
    individualAnalytics: true,
  }));
} finally {
  if (
    linkId === null &&
    createAttempted &&
    (createResponseStatus === null || createResponseStatus === 201 || createResponseStatus >= 500)
  ) {
    await attemptCleanup("temporary link lookup", async () => {
      const result = await pool.query(
        `SELECT id
           FROM links
          WHERE custom_alias = $1
            AND original_url = $2`,
        [alias, destination]
      );
      if (result.rows.length > 1) {
        throw new Error("Multiple rows matched the temporary verification link");
      }
      if (result.rows.length === 1 && isValidLinkId(result.rows[0].id)) {
        linkId = result.rows[0].id;
      } else if (createResponseStatus === 201) {
        throw new Error("The created temporary verification link could not be identified");
      }
    });
  }

  let ownedLinkId = null;
  if (linkId !== null) {
    await attemptCleanup("temporary link ownership check", async () => {
      const result = await pool.query(
        `SELECT id
           FROM links
          WHERE id = $1
            AND custom_alias = $2
            AND original_url = $3`,
        [linkId, alias, destination]
      );
      if (result.rows.length !== 1) {
        throw new Error("The link ID did not match this test run's unique alias and destination");
      }
      ownedLinkId = result.rows[0].id;
    });
  }

  if (ownedLinkId !== null) {
    await attemptCleanup("click-record deletion", () =>
      pool.query(
        `DELETE FROM clicks
          WHERE link_id = $1
            AND EXISTS (
              SELECT 1
                FROM links
               WHERE id = $1
                 AND custom_alias = $2
                 AND original_url = $3
            )`,
        [ownedLinkId, alias, destination]
      )
    );
    await attemptCleanup("test-link deletion", async () => {
      const result = await pool.query(
        `DELETE FROM links
          WHERE id = $1
            AND custom_alias = $2
            AND original_url = $3`,
        [ownedLinkId, alias, destination]
      );
      if (result.rowCount !== 1) {
        throw new Error("The temporary verification link was not deleted");
      }
    });
  }

  await attemptCleanup("PostgreSQL pool close", () => pool.end());

  if (cleanupFailures.length > 0) {
    process.exitCode = 1;
  }
}
