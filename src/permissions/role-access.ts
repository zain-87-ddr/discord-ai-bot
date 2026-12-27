import type { GuildMember } from "discord.js";
import type { RoleConfigStore } from "../storage/role-config-store.js";

export type AdminTier = "upper" | "staff" | "none";

/**
 * Resolves the member's configured administration tier on every call.
 * Upper administration always wins when a member has roles in both tiers.
 */
export function resolveAdminTier(
  member: GuildMember,
  roleConfigStore: RoleConfigStore,
): AdminTier {
  if (member.id && member.guild.ownerId && member.id === member.guild.ownerId) return "upper";

  const configuration = roleConfigStore.get(member.guild.id);

  if (configuration.upperRoleIds.some((roleId) => member.roles.cache.has(roleId))) {
    return "upper";
  }

  if (configuration.staffRoleIds.some((roleId) => member.roles.cache.has(roleId))) {
    return "staff";
  }

  return "none";
}
