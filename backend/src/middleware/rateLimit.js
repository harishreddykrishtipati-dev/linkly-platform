export function createRateLimiter({ windowMs, maxRequests, maxTrackedClients = 10_000 }) {
  for (const [name, value] of Object.entries({ windowMs, maxRequests, maxTrackedClients })) {
    if (!Number.isSafeInteger(value) || value <= 0) {
      throw new TypeError(`${name} must be a positive safe integer`);
    }
  }

  const windows = new Map();

  return function rateLimit(req, res, next) {
    const now = Date.now();
    const key = req.ip || req.socket.remoteAddress || "unknown";

    for (const [client, window] of windows) {
      if (window.resetAt <= now) {
        windows.delete(client);
      }
    }

    let window = windows.get(key);
    if (!window || window.resetAt <= now) {
      // Keep the in-memory limiter bounded if requests arrive from many
      // distinct client addresses during one process lifetime.
      if (!windows.has(key) && windows.size >= maxTrackedClients) {
        const oldestClient = windows.keys().next().value;
        if (oldestClient !== undefined) windows.delete(oldestClient);
      }

      window = { count: 0, resetAt: now + windowMs };
      windows.set(key, window);
    } else {
      // Refresh insertion order so eviction favors the least recently used client.
      windows.delete(key);
      windows.set(key, window);
    }

    const retryAfter = Math.max(1, Math.ceil((window.resetAt - now) / 1000));
    res.setHeader("RateLimit-Limit", String(maxRequests));
    res.setHeader("RateLimit-Reset", String(retryAfter));

    if (window.count >= maxRequests) {
      res.setHeader("RateLimit-Remaining", "0");
      res.setHeader("Retry-After", String(retryAfter));
      return res.status(429).json({
        success: false,
        message: "Too many link management requests. Please try again later.",
      });
    }

    window.count += 1;
    res.setHeader("RateLimit-Remaining", String(maxRequests - window.count));
    return next();
  };
}
