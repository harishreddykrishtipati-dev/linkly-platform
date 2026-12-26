import test from "node:test";
import assert from "node:assert/strict";
import { validateUrl } from "../src/controllers/links.controller.js";

test("validateUrl accepts HTTP and HTTPS URLs", () => {
  assert.equal(validateUrl("https://example.com/path"), "https://example.com/path");
  assert.equal(validateUrl("http://example.com"), "http://example.com/");
});

test("validateUrl rejects unsupported protocols", () => {
  assert.equal(validateUrl("ftp://example.com"), null);
  assert.equal(validateUrl("javascript:alert(1)"), null);
});

test("validateUrl rejects malformed and non-string input", () => {
  assert.equal(validateUrl("not a url"), null);
  assert.equal(validateUrl(""), null);
  assert.equal(validateUrl(123), null);
  assert.equal(validateUrl({ toString: () => "https://example.com" }), null);
});
