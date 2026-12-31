import assert from "node:assert/strict";
import test from "node:test";
import { handleConversationRequest } from "../dist/ai/conversation-service.js";
import { ConversationContextStore } from "../dist/ai/conversation-context.js";
import { convertToComponentsV2, prepareReplyPayload } from "../dist/embeds/system.js";

function createRequest({ destination = "channel", userId = "user-1", guildId = "guild-1", channelId = "channel-1" } = {}) {
  const deliveries = [];
  const sourceMessage = {
    guildId,
    channelId,
    id: "message-1",
    author: {
      id: userId,
      send: async (content) => deliveries.push({ type: "dm", content }),
    },
    channel: {
      send: async (payload) => deliveries.push({ type: "channel", payload }),
    },
    reply: async (payload) => deliveries.push({ type: "legacy-reply", payload }),
  };

  return {
    request: {
      sourceMessage,
      prompt: "مرحبا",
      destination,
      repliedToBotMessage: null,
    },
    deliveries,
  };
}

test("channel send policy preserves ordinary text instead of converting it to Components V2", () => {
  const payload = { content: "AI answer as plain text" };
  const result = convertToComponentsV2(payload, "guild-1", false);
  assert.equal(result, payload);
  assert.equal(result.content, "AI answer as plain text");
  assert.equal(result.flags, undefined);
  assert.equal(result.components, undefined);
});

test("preserves the AI plain-text marker through the message.reply policy", () => {
  const payload = {
    content: "AI response",
    allowedMentions: { repliedUser: true, parse: [] },
    __plainTextAI: true,
  };

  assert.equal(prepareReplyPayload(payload, "guild-1"), payload);
  assert.equal(prepareReplyPayload({ content: "ordinary response" }, "guild-1").flags !== undefined, true);
});

test("generates an Arabic reply, stores both turns, and delivers in the channel", async () => {
  const { request, deliveries } = createRequest();
  const contextStore = new ConversationContextStore();
  let providerInput;

  await handleConversationRequest(request, {
    contextStore,
    provider: {
      generateReply: async (input) => {
        providerInput = input;
        return "أهلًا!";
      },
    },
  });

  assert.equal(providerInput.language, "ar");
  assert.deepEqual(providerInput.messages, [{ role: "user", content: "مرحبا" }]);
  assert.equal(deliveries.length, 1);
  assert.equal(deliveries[0].type, "channel");
  assert.equal(deliveries[0].payload.content, "أهلًا!");
  assert.deepEqual(deliveries[0].payload.reply, { messageReference: "message-1" });
  assert.equal("components" in deliveries[0].payload, false);
  assert.deepEqual(deliveries[0].payload.allowedMentions, { repliedUser: true, parse: [] });
  assert.equal(deliveries[0].payload.__plainTextAI, true);
  assert.deepEqual(contextStore.getMessages({
    guildId: "guild-1",
    channelId: "channel-1",
    userId: "user-1",
  }), [
    { role: "user", content: "مرحبا" },
    { role: "assistant", content: "أهلًا!" },
  ]);
});

test("reuses only the same member's conversation history and detects English", async () => {
  const { request } = createRequest({ userId: "user-2" });
  const contextStore = new ConversationContextStore();
  contextStore.addMessage(
    { guildId: "guild-1", channelId: "channel-1", userId: "user-2" },
    { role: "assistant", content: "Previous answer" },
  );
  contextStore.addMessage(
    { guildId: "guild-1", channelId: "channel-1", userId: "user-3" },
    { role: "assistant", content: "Other member history" },
  );

  let providerInput;
  await handleConversationRequest({ ...request, prompt: "Hello there" }, {
    contextStore,
    provider: {
      generateReply: async (input) => {
        providerInput = input;
        return "Hi!";
      },
    },
  });

  assert.equal(providerInput.language, "en");
  assert.deepEqual(providerInput.messages, [
    { role: "assistant", content: "Previous answer" },
    { role: "user", content: "Hello there" },
  ]);
});

test("delivers a DM response when requested", async () => {
  const { request, deliveries } = createRequest({ destination: "dm" });

  await handleConversationRequest(request, {
    contextStore: new ConversationContextStore(),
    provider: { generateReply: async () => "Private reply" },
  });

  assert.equal(deliveries.length, 1);
  assert.equal(deliveries[0].type, "dm");
  assert.equal(deliveries[0].content.content, "Private reply");
  assert.deepEqual(deliveries[0].content.allowedMentions, { parse: [] });
  assert.equal(deliveries[0].content.__plainTextAI, true);
});

test("does not store an empty provider response", async () => {
  const { request } = createRequest();
  const contextStore = new ConversationContextStore();

  await assert.rejects(
    handleConversationRequest(request, {
      contextStore,
      provider: { generateReply: async () => "  " },
    }),
    /empty response/,
  );

  assert.deepEqual(contextStore.getMessages({
    guildId: "guild-1",
    channelId: "channel-1",
    userId: "user-1",
  }), []);
});

test("supports direct-message conversations with an isolated DM history scope", async () => {
  const { request, deliveries } = createRequest({ guildId: null, channelId: "dm-channel-1" });
  const contextStore = new ConversationContextStore();

  await handleConversationRequest(request, {
    contextStore,
    provider: { generateReply: async () => "I can help with that." },
  });

  assert.equal(deliveries.length, 1);
  assert.equal(deliveries[0].type, "channel");
  assert.equal(deliveries[0].payload.content, "I can help with that.");
  assert.deepEqual(deliveries[0].payload.reply, { messageReference: "message-1" });
  assert.deepEqual(contextStore.getMessages({
    guildId: "direct-messages",
    channelId: "dm-channel-1",
    userId: "user-1",
  }), [
    { role: "user", content: "مرحبا" },
    { role: "assistant", content: "I can help with that." },
  ]);
});

test("delivers generated source code as a downloadable file", async () => {
  const { request, deliveries } = createRequest();
  await handleConversationRequest(request, {
    contextStore: new ConversationContextStore(),
    provider: {
      generateReply: async () => "Here is the file:\n```ts path=src/example.ts\nexport const answer = 42;\n```",
    },
  });
  assert.equal(deliveries.length, 1);
  assert.equal(deliveries[0].payload.files.length, 1);
  assert.equal(deliveries[0].payload.files[0].name, "example.ts");
});

test("splits long AI answers into plain-text Discord messages without pinging on every part", async () => {
  const { request, deliveries } = createRequest();
  await handleConversationRequest(request, {
    contextStore: new ConversationContextStore(),
    provider: { generateReply: async () => "x".repeat(4_200) },
  });

  assert.equal(deliveries.length, 3);
  assert.ok(deliveries.every((delivery) => delivery.payload.content.length <= 1_900));
  assert.ok(deliveries.every((delivery) => delivery.payload.__plainTextAI === true));
  assert.ok(deliveries.every((delivery) => delivery.payload.reply.messageReference === "message-1"));
  assert.deepEqual(deliveries.map((delivery) => delivery.payload.allowedMentions.repliedUser), [true, false, false]);
});
