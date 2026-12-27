import test from "node:test";
import assert from "node:assert/strict";
import { getWarningAction, MAX_WARNINGS, WARNING_WINDOW_MS, WARNING_TIMEOUT_MS } from "../dist/warnings/policy.js";

test("warning milestones are cumulative: timeout at 3 and 6, ban at 9", () => {
  assert.equal(getWarningAction(1), null);
  assert.equal(getWarningAction(2), null);
  assert.equal(getWarningAction(3), "timeout");
  assert.equal(getWarningAction(4), null);
  assert.equal(getWarningAction(5), null);
  assert.equal(getWarningAction(6), "timeout");
  assert.equal(getWarningAction(7), null);
  assert.equal(getWarningAction(8), null);
  assert.equal(getWarningAction(9), "ban");
  assert.equal(getWarningAction(10), "ban");
});

test("warning policy uses a four-day inactivity window and 30-minute timeouts", () => {
  assert.equal(MAX_WARNINGS, 9);
  assert.equal(WARNING_WINDOW_MS, 4 * 24 * 60 * 60 * 1000);
  assert.equal(WARNING_TIMEOUT_MS, 30 * 60 * 1000);
});

test("invalid warning counts do not trigger moderation actions", () => {
  assert.equal(getWarningAction(0), null);
  assert.equal(getWarningAction(-1), null);
  assert.equal(getWarningAction(1.5), null);
});
