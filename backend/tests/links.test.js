import test from "node:test";
import assert from "node:assert/strict";
import { isValidLinkId, validateUrl } from "../src/controllers/links.controller.js";

test("validateUrl accepts HTTP and HTTPS URLs", () => {
  assert.equal(validateUrl("https://example.com/path"), "https://example.com/path");
  assert.equal(validateUrl("http://example.com"), "http://example.com/");
});

test("validateUrl rejects unsupported protocols", () => {
  assert.equal(validateUrl("ftp://example.com"), null);
  assert.equal(validateUrl("javascript:alert(1)"), null);
});

test("validateUrl rejects malformed URLs", () => {
  assert.equal(validateUrl("not a url"), null);
  assert.equal(validateUrl(""), null);
  assert.equal(validateUrl(123), null);
  assert.equal(validateUrl({ toString: () => "https://example.com" }), null);
});


test("isValidLinkId accepts positive integer ID strings", () => {
  assert.equal(isValidLinkId("1"), true);
  assert.equal(isValidLinkId("42"), true);
});

test("isValidLinkId rejects non-numeric and malformed IDs", () => {
  for (const id of ["", "abc", "1a", "-1", "1.5", " 1", "1 ", "0", "000", "9007199254740992"]) {
    assert.equal(isValidLinkId(id), false);
  }
  assert.equal(isValidLinkId(1), false);
});
