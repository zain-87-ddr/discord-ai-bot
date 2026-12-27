import assert from "node:assert/strict";
import test from "node:test";
import { isServerManagementRequest } from "../dist/discord/server-manager.js";

test("recognizes conversational Egyptian Arabic full-server setup requests", () => {
  assert.equal(
    isServerManagementRequest("عايزك تعملي السيرفر ده جاهز من كل شيء بشكل احترافي و ب تشانلات شكلها حلو و رولات للميبمرز و تعمل نظام اوتو رول ل رول الميمبر"),
    true,
  );
});

test("recognizes common server setup phrasings", () => {
  for (const prompt of [
    "جهزلي السيرفر",
    "اعمل رومات ورولات للسيرفر",
    "Build a complete Discord server setup",
    "Create channels and roles",
  ]) {
    assert.equal(isServerManagementRequest(prompt), true, prompt);
  }
});

test("does not classify unrelated messages as server setup", () => {
  for (const prompt of [
    "اشرحلي يعني ايه اوتو رول",
    "اكتبلي كود JavaScript",
    "What is a Discord role?",
  ]) {
    assert.equal(isServerManagementRequest(prompt), false, prompt);
  }
});
