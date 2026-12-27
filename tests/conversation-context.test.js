import test from "node:test";
import assert from "node:assert/strict";
import { ConversationContextStore } from "../dist/ai/conversation-context.js";

const scope = {
  guildId: "guild-1",
  channelId: "channel-1",
  userId: "user-1",
};

test("keeps histories isolated by server, channel, and member", () => {
  const store = new ConversationContextStore();

  store.addMessage(scope, { role: "user", content: "hello" });

  assert.equal(store.getMessages(scope).length, 1);
  assert.equal(
    store.getMessages({ ...scope, userId: "user-2" }).length,
    0,
  );
  assert.equal(
    store.getMessages({ ...scope, guildId: "guild-2" }).length,
    0,
  );
  assert.equal(
    store.getMessages({ ...scope, channelId: "channel-2" }).length,
    0,
  );
});

test("keeps only the configured number of latest messages", () => {
  const store = new ConversationContextStore(2);

  store.addMessage(scope, { role: "user", content: "one" });
  store.addMessage(scope, { role: "assistant", content: "two" });
  store.addMessage(scope, { role: "user", content: "three" });

  assert.deepEqual(
    store.getMessages(scope).map((message) => message.content),
    ["two", "three"],
  );
});

test("returns copies and supports clearing one conversation", () => {
  const store = new ConversationContextStore();
  store.addMessage(scope, { role: "user", content: "hello" });

  const returned = store.getMessages(scope);
  returned[0].content = "changed";

  assert.equal(store.getMessages(scope)[0].content, "hello");

  store.clear(scope);
  assert.deepEqual(store.getMessages(scope), []);
});

test("rejects invalid history limits", () => {
  assert.throws(() => new ConversationContextStore(1), RangeError);
  assert.throws(() => new ConversationContextStore(2.5), RangeError);
});
