import test from "node:test";
import assert from "node:assert/strict";
import { securityHeaders } from "../src/middleware/securityHeaders.js";

test("security headers middleware applies browser security headers", () => {
  const headers = {};
  let nextCalls = 0;
  const response = {
    setHeader(name, value) {
      headers[name] = value;
    },
  };

  securityHeaders({}, response, () => {
    nextCalls += 1;
  });

  assert.deepEqual(headers, {
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "DENY",
    "Referrer-Policy": "strict-origin-when-cross-origin",
    "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
  });
  assert.equal(nextCalls, 1);
});
