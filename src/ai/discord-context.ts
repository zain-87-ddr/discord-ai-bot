import type { Message } from "discord.js";

function truncate(value: string, maxLength = 90): string {
  return value.length > maxLength ? `${value.slice(0, maxLength - 1)}…` : value;
}

/** Minimal server facts for grounded answers; deliberately excludes member lists and personal data. */
export function buildDiscordContext(message: Message): string | undefined {
  const guild = message.guild;
  if (!guild) return undefined;

  const roles = guild.roles.cache
    .filter((role) => role.id !== guild.id)
    .sort((a, b) => b.position - a.position)
    .map((role) => truncate(role.name, 70))
    .slice(0, 60);

  const channels = guild.channels.cache
    .filter((channel) => channel.type !== 4)
    .map((channel) => {
      const category = channel.parent?.name ? ` / ${truncate(channel.parent.name, 40)}` : "";
      return `#${truncate(channel.name, 70)}${category}`;
    })
    .slice(0, 80);

  const memberRoles = message.member?.roles.cache
    .filter((role) => role.id !== guild.id)
    .map((role) => role.name)
    .slice(0, 20) ?? [];

  return [
    `Server: ${guild.name} (${guild.id})`,
    `Member count: ${guild.memberCount}`,
    `Current channel: #${message.channel.isDMBased() ? "direct-message" : message.channel.isTextBased() && "name" in message.channel ? message.channel.name : "unknown"}`,
    `Asking member roles: ${memberRoles.join(", ") || "none"}`,
    `Server roles: ${roles.join(", ") || "none"}`,
    `Server channels: ${channels.join(", ") || "none"}`,
  ].join("\n");
}
