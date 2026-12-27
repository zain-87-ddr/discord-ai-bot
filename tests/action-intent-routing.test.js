import assert from "node:assert/strict";
import test from "node:test";
import { isPotentialAIActionRequest } from "../dist/ai/action-agent.js";

test("recognizes natural-language moderation and channel-management requests", () => {
  for (const prompt of [
    "اقفل الروم ده",
    "غير اسم العضو",
    "اديه رول Member",
    "timeout @user 10 minutes",
    "ban this member",
    "create a channel named support",
    "اعمل تصنيف اسمه الادارة",
    "ظبط الاوتو رول على Member",
    "set the auto role to Member",
    "اكتب وصف لقناة القوانين",
    "غير لون رول المشرفين للأزرق",
    "edit role Moderator color to #5865F2",
  ]) {
    assert.equal(isPotentialAIActionRequest(prompt), true, prompt);
  }
});

test("does not route ordinary questions or programming requests to the action planner", () => {
  for (const prompt of [
    "اشرحلي الفرق بين Java و Python",
    "اكتبلي كود بوت ديسكورد",
    "What is recursion?",
    "Can you review this code?",
  ]) {
    assert.equal(isPotentialAIActionRequest(prompt), false, prompt);
  }
});
