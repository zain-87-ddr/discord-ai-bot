import assert from "node:assert/strict";
import test from "node:test";
import { ConversationRequestGuard } from "../dist/discord/conversation-request-guard.js";

test("allows the first request and enforces a per-member cooldown", () => {
  const guard = new ConversationRequestGuard(3_000, 100);
  assert.deepEqual(guard.check("user-1", "hello", 10_000), { allowed: true });
  assert.deepEqual(guard.check("user-1", "again", 12_999), {
    allowed: false,
    reason: "cooldown",
  });
  assert.deepEqual(guard.check("user-1", "again", 13_000), { allowed: true });
});

test("keeps cooldowns isolated between members", () => {
  const guard = new ConversationRequestGuard();
  assert.deepEqual(guard.check("user-1", "hello", 1_000), { allowed: true });
  assert.deepEqual(guard.check("user-2", "hello", 1_001), { allowed: true });
});

test("rejects prompts above the configured length without consuming cooldown", () => {
  const guard = new ConversationRequestGuard(3_000, 5);
  assert.deepEqual(guard.check("user-1", "123456", 1_000), {
    allowed: false,
    reason: "too_long",
  });
  assert.deepEqual(guard.check("user-1", "12345", 1_001), { allowed: true });
});

test("validates configuration", () => {
  assert.throws(() => new ConversationRequestGuard(-1), RangeError);
  assert.throws(() => new ConversationRequestGuard(1, 0), RangeError);
  assert.throws(() => new ConversationRequestGuard(1, 10, 0), RangeError);
});
