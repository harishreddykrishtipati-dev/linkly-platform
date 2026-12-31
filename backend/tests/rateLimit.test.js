import test from "node:test";
import assert from "node:assert/strict";
import { createRateLimiter } from "../src/middleware/rateLimit.js";

function createResponse() {
  return {
    headers: {},
    statusCode: null,
    body: null,
    setHeader(name, value) {
      this.headers[name] = value;
    },
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(body) {
      this.body = body;
      return this;
    },
  };
}

test("rate limiter rejects requests after the configured limit", () => {
  const rateLimit = createRateLimiter({ windowMs: 60_000, maxRequests: 1 });
  let nextCalls = 0;
  const request = { ip: "127.0.0.1" };

  const firstResponse = createResponse();
  rateLimit(request, firstResponse, () => {
    nextCalls += 1;
  });

  const secondResponse = createResponse();
  rateLimit(request, secondResponse, () => {
    nextCalls += 1;
  });

  assert.equal(nextCalls, 1);
  assert.equal(secondResponse.statusCode, 429);
  assert.equal(secondResponse.headers["RateLimit-Remaining"], "0");
  assert.equal(secondResponse.headers["Retry-After"] > 0, true);
});

test("rate limiter maintains separate windows per client IP", () => {
  const rateLimit = createRateLimiter({ windowMs: 60_000, maxRequests: 1 });
  let nextCalls = 0;

  rateLimit({ ip: "127.0.0.1" }, createResponse(), () => {
    nextCalls += 1;
  });
  rateLimit({ ip: "::1" }, createResponse(), () => {
    nextCalls += 1;
  });

  assert.equal(nextCalls, 2);
});

test("rate limiter bounds tracked client windows", () => {
  const rateLimit = createRateLimiter({
    windowMs: 60_000,
    maxRequests: 1,
    maxTrackedClients: 1,
  });
  let nextCalls = 0;

  rateLimit({ ip: "127.0.0.1" }, createResponse(), () => {
    nextCalls += 1;
  });
  rateLimit({ ip: "::1" }, createResponse(), () => {
    nextCalls += 1;
  });

  const returningClientResponse = createResponse();
  rateLimit({ ip: "127.0.0.1" }, returningClientResponse, () => {
    nextCalls += 1;
  });

  assert.equal(nextCalls, 3);
  assert.equal(returningClientResponse.statusCode, null);
  assert.equal(returningClientResponse.headers["RateLimit-Remaining"], "0");
});


test("rate limiter rejects invalid configuration", () => {
  for (const options of [
    { windowMs: 0, maxRequests: 1 },
    { windowMs: 1000, maxRequests: 0 },
    { windowMs: 1000, maxRequests: 1, maxTrackedClients: 0 },
    { windowMs: -1, maxRequests: 1 },
    { windowMs: 1000, maxRequests: 1.5 },
  ]) {
    assert.throws(() => createRateLimiter(options), TypeError);
  }
});

test("rate limiter accepts explicit valid capacity settings", () => {
  assert.doesNotThrow(() => createRateLimiter({
    windowMs: 1000,
    maxRequests: 5,
    maxTrackedClients: 20,
  }));
});


test("rate limiter resets a client window after its duration", () => {
  const originalNow = Date.now;
  let currentTime = 10_000;
  Date.now = () => currentTime;

  try {
    const rateLimit = createRateLimiter({
      windowMs: 1_000,
      maxRequests: 1,
    });
    let nextCalls = 0;

    const firstResponse = createResponse();
    rateLimit({ ip: "127.0.0.1" }, firstResponse, () => {
      nextCalls += 1;
    });

    const limitedResponse = createResponse();
    rateLimit({ ip: "127.0.0.1" }, limitedResponse, () => {
      nextCalls += 1;
    });

    currentTime += 1_001;
    const resetResponse = createResponse();
    rateLimit({ ip: "127.0.0.1" }, resetResponse, () => {
      nextCalls += 1;
    });

    assert.equal(limitedResponse.statusCode, 429);
    assert.equal(resetResponse.statusCode, null);
    assert.equal(resetResponse.headers["RateLimit-Remaining"], "0");
    assert.equal(nextCalls, 2);
  } finally {
    Date.now = originalNow;
  }
});
