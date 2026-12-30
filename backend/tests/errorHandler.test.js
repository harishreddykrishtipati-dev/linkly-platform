import test from "node:test";
import assert from "node:assert/strict";
import { errorHandler } from "../src/middleware/errorHandler.js";

function createResponse(headersSent = false) {
  return {
    headersSent,
    statusCode: null,
    body: null,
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

test("error handler returns 413 for oversized request bodies", () => {
  const res = createResponse();
  errorHandler({ type: "entity.too.large" }, {}, res, () => {});
  assert.equal(res.statusCode, 413);
  assert.equal(res.body.message, "Request body is too large");
});

test("error handler returns 400 for malformed JSON", () => {
  const res = createResponse();
  const error = Object.assign(new SyntaxError("parser detail"), { status: 400, body: "{" });
  errorHandler(error, {}, res, () => {});
  assert.equal(res.statusCode, 400);
  assert.equal(res.body.message, "Request body must contain valid JSON");
});

test("error handler returns 403 for disallowed CORS origins", () => {
  const res = createResponse();
  errorHandler(new Error("Origin is not allowed by CORS"), {}, res, () => {});
  assert.equal(res.statusCode, 403);
  assert.equal(res.body.message, "Origin is not allowed");
});

test("error handler hides unexpected internal error details", () => {
  const res = createResponse();
  const originalError = console.error;
  console.error = () => {};
  try {
    errorHandler(new Error("database password leaked"), {}, res, () => {});
  } finally {
    console.error = originalError;
  }
  assert.equal(res.statusCode, 500);
  assert.equal(res.body.message, "Internal server error");
  assert.equal(JSON.stringify(res.body).includes("database password"), false);
});

test("error handler delegates when response headers were already sent", () => {
  const res = createResponse(true);
  let forwardedError;
  const error = new Error("late failure");
  errorHandler(error, {}, res, (received) => {
    forwardedError = received;
  });
  assert.equal(forwardedError, error);
  assert.equal(res.statusCode, null);
});
