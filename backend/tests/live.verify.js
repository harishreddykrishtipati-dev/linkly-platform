import assert from "node:assert/strict";

const baseUrl = (process.env.LINKLY_VERIFY_BASE_URL || "http://127.0.0.1:5000").replace(/\/$/, "");
let createdLinkId;

async function api(path, options = {}) {
  const response = await fetch(`${baseUrl}${path}`, {
    ...options,
    headers: { "Content-Type": "application/json", ...options.headers },
  });
  const body = await response.json().catch(() => ({}));
  return { response, body };
}

try {
  const health = await api("/api/health");
  assert.equal(health.response.status, 200, "API health endpoint should return HTTP 200");
  assert.equal(health.body.success, true, "API should report a healthy state");

  const create = await api("/api/links", {
    method: "POST",
    body: JSON.stringify({
      url: "https://example.com/linkly-live-verification",
      custom_alias: null,
    }),
  });
  assert.equal(create.response.status, 201, `Link creation failed: ${create.body.message || create.response.status}`);
  assert.ok(create.body.data?.id, "Create response should include the new link ID");
  createdLinkId = create.body.data.id;
  const shortCode = create.body.data.custom_alias || create.body.data.short_code;
  assert.ok(shortCode, "Create response should include a short code");

  const redirect = await fetch(`${baseUrl}/${encodeURIComponent(shortCode)}`, {
    redirect: "manual",
  });
  assert.equal(redirect.status, 302, "Short URL should return HTTP 302");
  assert.equal(redirect.headers.get("location"), "https://example.com/linkly-live-verification");

  const analytics = await api("/api/analytics?range=all");
  assert.equal(analytics.response.status, 200, "Analytics endpoint should return HTTP 200");
  assert.equal(analytics.body.success, true, "Analytics endpoint should report success");

  const remove = await api(`/api/links/${createdLinkId}`, { method: "DELETE" });
  assert.equal(remove.response.status, 200, `Temporary link cleanup failed: ${remove.body.message || remove.response.status}`);
  createdLinkId = undefined;

  console.log("Live verification passed: health, create, redirect, analytics, and cleanup.");
} catch (error) {
  console.error("Live verification failed:", error.message);
  process.exitCode = 1;
} finally {
  if (createdLinkId !== undefined) {
    try {
      const cleanup = await api(`/api/links/${createdLinkId}`, { method: "DELETE" });
      if (!cleanup.response.ok) {
        console.error(`WARNING: could not clean up temporary link ${createdLinkId}.`);
        process.exitCode = 1;
      }
    } catch (cleanupError) {
      console.error("WARNING: temporary link cleanup request failed:", cleanupError.message);
      process.exitCode = 1;
    }
  }
}
