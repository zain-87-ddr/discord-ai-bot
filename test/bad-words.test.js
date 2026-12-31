import test from "node:test";
import assert from "node:assert/strict";
import { matchesWord } from "../dist/automod/bad-words.js";

test("matches prohibited words at word boundaries", () => {
  assert.equal(matchesWord("That is a blocked word!", "blocked"), true);
  assert.equal(matchesWord("blockedword", "blocked"), false);
});

test("normalizes Arabic diacritics and common alif variants", () => {
  assert.equal(matchesWord("إِحْتِرام", "احترام"), true);
  assert.equal(matchesWord("الكلمة", "الكلمه"), false);
});

test("treats configured words as literal text, not regular expressions", () => {
  assert.equal(matchesWord("This contains a.b exactly.", "a.b"), true);
  assert.equal(matchesWord("This contains axb instead.", "a.b"), false);
});

test("does not match an empty prohibited word", () => {
  assert.equal(matchesWord("any text", "   "), false);
});
