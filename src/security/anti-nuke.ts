import { AuditLogEvent, Events, PermissionFlagsBits, type Client, type Guild, type GuildMember } from "discord.js";
import type { RoleConfigStore } from "../storage/role-config-store.js";

const WINDOW_MS = 10_000;
const ENFORCEMENT_COOLDOWN_MS = 60_000;
const BAN_BURST_LIMIT = 6;
const CHANNEL_DELETE_LIMIT = 3;
const ROLE_DELETE_LIMIT = 3;
const COMBINED_DESTRUCTIVE_LIMIT = 5;

type ActionBucket = "ban" | "channel-delete" | "role-delete" | "destructive";

const actionBuckets = new Map<string, number[]>();
const enforcementCooldowns = new Map<string, number>();

function classifyAction(action: AuditLogEvent): ActionBucket[] {
  switch (action) {
    case AuditLogEvent.MemberBanAdd:
      return ["ban", "destructive"];
    case AuditLogEvent.ChannelDelete:
      return ["channel-delete", "destructive"];
    case AuditLogEvent.RoleDelete:
      return ["role-delete", "destructive"];
    case AuditLogEvent.MemberKick:
    case AuditLogEvent.WebhookCreate:
    case AuditLogEvent.WebhookDelete:
    case AuditLogEvent.ChannelOverwriteCreate:
    case AuditLogEvent.ChannelOverwriteUpdate:
    case AuditLogEvent.ChannelOverwriteDelete:
    case AuditLogEvent.BotAdd:
      return ["destructive"];
    default:
      return [];
  }
}

function addToWindow(key: string, now: number): number {
  const recent = (actionBuckets.get(key) ?? []).filter((time) => now - time <= WINDOW_MS);
  recent.push(now);
  actionBuckets.set(key, recent);
  return recent.length;
}

function isTrustedAdministrator(guild: Guild, member: GuildMember, roleConfigStore: RoleConfigStore): boolean {
  if (member.id === guild.ownerId) return true;
  const trustedRoleIds = roleConfigStore.get(guild.id).upperRoleIds;
  return trustedRoleIds.some((roleId) => member.roles.cache.has(roleId));
}

async function sendSecurityAlert(guild: Guild, message: string): Promise<void> {
  const systemChannel = guild.systemChannel;
  const channel = systemChannel?.isTextBased() && systemChannel.isSendable()
    ? systemChannel
    : guild.channels.cache.find((item) => item.isTextBased() && item.isSendable());

  if (!channel || !channel.isTextBased() || !channel.isSendable()) {
    console.warn(`[AntiNuke] No sendable alert channel in guild ${guild.id}: ${message}`);
    return;
  }

  await channel.send({ content: message, allowedMentions: { parse: [] } }).catch((error: unknown) => {
    console.error("[AntiNuke] Failed to send security alert:", error);
  });
}

async function containExecutor(guild: Guild, executorId: string, roleConfigStore: RoleConfigStore, reason: string): Promise<void> {
  if (executorId === guild.client.user?.id) return;

  const now = Date.now();
  const cooldownKey = `${guild.id}:${executorId}`;
  if (now - (enforcementCooldowns.get(cooldownKey) ?? 0) < ENFORCEMENT_COOLDOWN_MS) return;
  enforcementCooldowns.set(cooldownKey, now);

  try {
    const member = await guild.members.fetch(executorId);
    if (isTrustedAdministrator(guild, member, roleConfigStore)) {
      await sendSecurityAlert(guild, `⚠️ Anti-Nuke رصد نشاطًا إداريًا كثيفًا من مسؤول موثوق (${member.user.tag})، ولم يغيّر رتبته تلقائيًا. السبب: ${reason}`);
      return;
    }

    const botMember = guild.members.me ?? await guild.members.fetchMe();
    if (!botMember.permissions.has(PermissionFlagsBits.ManageRoles)) {
      await sendSecurityAlert(guild, `🚨 Anti-Nuke اكتشف نشاطًا تدميريًا من <@${executorId}>، لكن البوت يفتقد صلاحية Manage Roles ولم يستطع احتواء الحساب.`);
      return;
    }

    const removableRoleIds = member.roles.cache
      .filter((role) => role.id !== guild.id && !role.managed && role.position < botMember.roles.highest.position)
      .map((role) => role.id);

    if (removableRoleIds.length > 0) {
      await member.roles.remove(removableRoleIds, `Anti-Nuke automatic containment: ${reason}`);
    }

    await sendSecurityAlert(
      guild,
      `🚨 **Anti-Nuke فعّل الحماية**\nالحساب: <@${executorId}> (${executorId})\nالسبب: ${reason}\nالرولات التي أزيلت: ${removableRoleIds.length}\nملاحظة: الرولات الأعلى من رتبة البوت أو المُدارة لا يمكن للبوت إزالتها.`,
    );
  } catch (error) {
    console.error(`[AntiNuke] Failed to contain executor ${executorId} in ${guild.id}:`, error);
    await sendSecurityAlert(guild, `🚨 Anti-Nuke رصد نشاطًا تدميريًا من <@${executorId}> لكنه فشل في احتواء الحساب. راجع صلاحيات البوت وAudit Log فورًا.`);
  }
}

/**
 * Watches Discord audit-log events for destructive bursts.
 * Requires GuildModeration intent, View Audit Log and Manage Roles.
 */
export function registerAntiNuke(client: Client, roleConfigStore: RoleConfigStore): void {
  client.on(Events.GuildAuditLogEntryCreate, async (entry, guild) => {
    try {
      const executorId = entry.executorId;
      if (!executorId) return;

      const buckets = classifyAction(entry.action);
      if (buckets.length === 0) return;

      const now = Date.now();
      const counts = new Map<ActionBucket, number>();
      for (const bucket of buckets) {
        counts.set(bucket, addToWindow(`${guild.id}:${executorId}:${bucket}`, now));
      }

      const banCount = counts.get("ban") ?? 0;
      const channelDeleteCount = counts.get("channel-delete") ?? 0;
      const roleDeleteCount = counts.get("role-delete") ?? 0;
      const destructiveCount = counts.get("destructive") ?? 0;

      let reason: string | null = null;
      if (banCount >= BAN_BURST_LIMIT) reason = `حظر ${banCount} أعضاء خلال ${WINDOW_MS / 1000} ثوانٍ`;
      else if (channelDeleteCount >= CHANNEL_DELETE_LIMIT) reason = `حذف ${channelDeleteCount} قنوات خلال ${WINDOW_MS / 1000} ثوانٍ`;
      else if (roleDeleteCount >= ROLE_DELETE_LIMIT) reason = `حذف ${roleDeleteCount} رولات خلال ${WINDOW_MS / 1000} ثوانٍ`;
      else if (destructiveCount >= COMBINED_DESTRUCTIVE_LIMIT) reason = `تنفيذ ${destructiveCount} إجراءات تدميرية خلال ${WINDOW_MS / 1000} ثوانٍ`;

      if (reason) await containExecutor(guild, executorId, roleConfigStore, reason);
    } catch (error) {
      console.error("[AntiNuke] Audit-log event handling failed:", error);
    }
  });
}
