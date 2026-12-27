import assert from "node:assert/strict";
import test from "node:test";
import { resolveAdminTier } from "../dist/permissions/role-access.js";
import { RoleConfigStore } from "../dist/storage/role-config-store.js";

function createMember(roleIds) {
  return {
    guild: { id: "guild-1" },
    roles: { cache: new Map(roleIds.map((id) => [id, { id }])) },
  };
}

test("upper administration takes precedence over staff", () => {
  const store = new RoleConfigStore(":memory:");
  try {
    store.setRoles("guild-1", "upper", ["upper-role"]);
    store.setRoles("guild-1", "staff", ["staff-role"]);

    assert.equal(resolveAdminTier(createMember(["upper-role", "staff-role"]), store), "upper");
    assert.equal(resolveAdminTier(createMember(["staff-role"]), store), "staff");
    assert.equal(resolveAdminTier(createMember(["other-role"]), store), "none");
  } finally {
    store.close();
  }
});
