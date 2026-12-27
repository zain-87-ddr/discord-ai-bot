import assert from "node:assert/strict";
import test from "node:test";
import { handlePingInteraction, pingCommand } from "../dist/commands/ping.js";

test("ping command is registered with the expected name", () => {
  assert.equal(pingCommand.name, "ping");
});

test("ping handler ignores other commands", async () => {
  const handled = await handlePingInteraction({ commandName: "setup_upper" });
  assert.equal(handled, false);
});
