import test from "node:test";
import assert from "node:assert/strict";
import { matchesWord } from "../dist/automod/bad-words.js";

test("bad words matching is case-insensitive and recognizes punctuation boundaries", () => {
  assert.equal(matchesWord("That WORD is blocked!", "word"), true);
  assert.equal(matchesWord("word, next", "word"), true);
  assert.equal(matchesWord("a word.", "word"), true);
});

test("bad words matching does not match inside another word", () => {
  assert.equal(matchesWord("swordfish", "word"), false);
  assert.equal(matchesWord("wording", "word"), false);
});

test("bad words matching supports Arabic words and Unicode normalization", () => {
  assert.equal(matchesWord("ده كلام ممنوع!", "ممنوع"), true);
  assert.equal(matchesWord("كلمةممنوعة", "ممنوع"), false);
});
