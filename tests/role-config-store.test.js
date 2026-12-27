import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { RoleConfigStore } from "../dist/storage/role-config-store.js";

test("role configuration is isolated by guild and persists after reopening", async () => {
  const directory = await mkdtemp(join(tmpdir(), "discord-ai-bot-"));
  const databasePath = join(directory, "roles.sqlite");

  try {
    const firstStore = new RoleConfigStore(databasePath);
    firstStore.setRoles("guild-a", "upper", ["role-1", "role-2", "role-1"]);
    firstStore.setRoles("guild-a", "staff", ["role-3"]);
    firstStore.setRoles("guild-b", "upper", ["role-4"]);
    firstStore.close();

    const secondStore = new RoleConfigStore(databasePath);
    assert.deepEqual(secondStore.get("guild-a").upperRoleIds, ["role-1", "role-2"]);
    assert.deepEqual(secondStore.get("guild-a").staffRoleIds, ["role-3"]);
    assert.deepEqual(secondStore.get("guild-b").upperRoleIds, ["role-4"]);
    assert.deepEqual(secondStore.get("guild-b").staffRoleIds, []);
    secondStore.close();
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

test("unknown guilds return empty role configuration", () => {
  const store = new RoleConfigStore(":memory:");
  try {
    assert.deepEqual(store.get("missing"), {
      guildId: "missing",
      upperRoleIds: [],
      staffRoleIds: [],
      updatedAt: 0,
    });
  } finally {
    store.close();
  }
});
