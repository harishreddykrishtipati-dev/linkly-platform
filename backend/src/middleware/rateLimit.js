export function createRateLimiter({ windowMs, maxRequests }) {
  if (!Number.isFinite(windowMs) || windowMs <= 0) {
    throw new TypeError("windowMs must be a positive number");
  }
  if (!Number.isInteger(maxRequests) || maxRequests <= 0) {
    throw new TypeError("maxRequests must be a positive integer");
  }

  const requests = new Map();
  let lastCleanup = Date.now();

  return function rateLimit(req, res, next) {
    const now = Date.now();
    if (now - lastCleanup >= windowMs) {
      for (const [key, timestamps] of requests) {
        const recent = timestamps.filter((timestamp) => now - timestamp < windowMs);
        if (recent.length) requests.set(key, recent);
        else requests.delete(key);
      }
      lastCleanup = now;
    }

    const key = req.ip || req.socket?.remoteAddress || "unknown";
    const recent = (requests.get(key) || []).filter((timestamp) => now - timestamp < windowMs);
    if (recent.length >= maxRequests) {
      res.setHeader("Retry-After", String(Math.ceil((windowMs - (now - recent[0])) / 1000)));
      return res.status(429).json({
        success: false,
        message: "Too many requests. Please try again later.",
      });
    }

    recent.push(now);
    requests.set(key, recent);
    return next();
  };
}
