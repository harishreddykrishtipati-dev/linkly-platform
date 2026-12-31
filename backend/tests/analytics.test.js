import test from "node:test";
import assert from "node:assert/strict";
import { isValidAnalyticsRange } from "../src/controllers/analytics.controller.js";

test("analytics range validator accepts every supported filter", () => {
  for (const range of ["today", "7d", "30d", "90d", "all"]) {
    assert.equal(isValidAnalyticsRange(range), true);
  }
});

test("analytics range validator rejects unsupported and non-string filters", () => {
  for (const range of ["", "1d", "365d", "TODAY", "7d ", null, undefined, 7, ["7d"]]) {
    assert.equal(isValidAnalyticsRange(range), false);
  }
});
