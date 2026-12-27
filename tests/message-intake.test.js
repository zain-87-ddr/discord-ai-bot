import assert from "node:assert/strict";
import test from "node:test";
import { getConversationRequest } from "../dist/discord/message-intake.js";

function createMessage(overrides = {}) {
  return {
    guildId: "guild-1",
    author: { id: "user-1", bot: false },
    channelId: "channel-1",
    channel: { isDMBased: () => false },
    content: "hello <@bot-1>",
    mentions: { users: { has: (id) => id === "bot-1" } },
    reference: null,
    fetchReference: async () => {
      throw new Error("No reference");
    },
    ...overrides,
  };
}

test("mention starts a public-channel conversation and removes the mention", async () => {
  const request = await getConversationRequest(createMessage(), "bot-1");
  assert.equal(request.prompt, "hello");
  assert.equal(request.destination, "channel");
  assert.equal(request.repliedToBotMessage, null);
});

test("a trailing dm marker changes the destination and is removed from the prompt", async () => {
  const request = await getConversationRequest(
    createMessage({ content: "<@bot-1> explain this please dm" }),
    "bot-1",
  );
  assert.equal(request.prompt, "explain this please");
  assert.equal(request.destination, "dm");
});

test("replying to a bot message starts a conversation without a mention", async () => {
  const botMessage = { author: { id: "bot-1" } };
  const request = await getConversationRequest(
    createMessage({
      content: "continue",
      mentions: { users: { has: () => false } },
      reference: { messageId: "message-1" },
      fetchReference: async () => botMessage,
    }),
    "bot-1",
  );
  assert.equal(request.prompt, "continue");
  assert.equal(request.repliedToBotMessage, botMessage);
});

test("direct messages start conversations without a bot mention", async () => {
  const request = await getConversationRequest(createMessage({
    guildId: null,
    content: "Can you help me write code?",
    channel: { isDMBased: () => true },
    mentions: { users: { has: () => false } },
  }), "bot-1");
  assert.equal(request.prompt, "Can you help me write code?");
  assert.equal(request.destination, "channel");
});

test("messages outside servers and DMs, and messages from bots, are ignored", async () => {
  assert.equal(await getConversationRequest(createMessage({
    guildId: null,
    channel: { isDMBased: () => false },
  }), "bot-1"), null);
  assert.equal(
    await getConversationRequest(createMessage({ author: { id: "other-bot", bot: true } }), "bot-1"),
    null,
  );
});
