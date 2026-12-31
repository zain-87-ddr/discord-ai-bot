import { Events, PermissionFlagsBits, type Client, type GuildMember } from "discord.js";
import { getAntiRaidConfig } from "./anti-raid-store.js";
import { sendAutoModLog } from "../logs/index.js";
import { getGuildTextLanguage } from "../i18n/runtime.js";

async function handleJoin(member: GuildMember): Promise<void> {
  if (member.user.bot) return;
  const config = await getAntiRaidConfig(member.guild.id);
  if (!config.enabled) return;
  if (member.id === member.guild.ownerId || member.permissions.has(PermissionFlagsBits.Administrator)) return;

  const botMember = member.guild.members.me ?? await member.guild.members.fetchMe();
  if (!botMember.permissions.has(PermissionFlagsBits.ModerateMembers) ||
      botMember.roles.highest.comparePositionTo(member.roles.highest) <= 0) {
    console.warn(`Anti-raid could not timeout member ${member.id} in guild ${member.guild.id}: missing permission or role hierarchy.`);
    return;
  }

  const language = await getGuildTextLanguage(member.guild.id);
  const reason = language === "ar" ? "حماية Anti-Raid مفعّلة: مهلة للأعضاء الجدد أثناء وضع الحماية." : "Anti-raid protection is enabled: new-member timeout.";
  await member.timeout(config.timeoutMinutes * 60_000, reason);
  await sendAutoModLog(
    member.guild,
    member.toString(),
    "Anti-Raid",
    language === "ar" ? "تم تطبيق تايم أوت على عضو جديد" : "New member timed out",
    language === "ar" ? `المدة: ${config.timeoutMinutes} دقيقة` : `Duration: ${config.timeoutMinutes} minutes`,
    "Member join",
  );
}
export function registerAntiRaid(client: Client): void {
  client.on(Events.GuildMemberAdd, member => {
    void handleJoin(member).catch(error => console.error("Anti-raid handler failed:", error));
  });
}
