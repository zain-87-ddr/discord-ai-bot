import assert from "node:assert/strict";
import test from "node:test";
import { parseModelJsonObject } from "../dist/ai/json.js";

test("parses plain and fenced JSON objects", () => {
  assert.deepEqual(parseModelJsonObject('{"action":"none"}'), { action: "none" });
  assert.deepEqual(parseModelJsonObject('```json\n{"action":"say","value":"hello"}\n```'), { action: "say", value: "hello" });
});

test("extracts a JSON object surrounded by harmless model text", () => {
  assert.deepEqual(parseModelJsonObject('Result:\n{"topic":"Use {braces} safely"}\nDone.'), { topic: "Use {braces} safely" });
});

test("rejects missing, malformed, incomplete, and non-object JSON", () => {
  assert.throws(() => parseModelJsonObject("no structured response"), /no JSON object/);
  assert.throws(() => parseModelJsonObject('{"action":}'), /malformed JSON/);
  assert.throws(() => parseModelJsonObject('{"action":"say"'), /incomplete JSON/);
  assert.throws(() => parseModelJsonObject('["not","an","object"]'), /no JSON object/);
});
test("preserves ordered multi-step action plans", () => {
  const plan = parseModelJsonObject('{"steps":[{"action":"create_category","category":"Community"},{"action":"create_channel","value":"chat","category":"Community"}]}');
  assert.equal(Array.isArray(plan.steps), true);
  assert.deepEqual((plan.steps as Array<{action:string}>).map((step) => step.action), ["create_category", "create_channel"]);
});

