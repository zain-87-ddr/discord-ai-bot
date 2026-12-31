import { PermissionFlagsBits, SlashCommandBuilder, type ChatInputCommandInteraction } from "discord.js";
import { getAntiRaidConfig, setAntiRaidConfig } from "../security/anti-raid-store.js";
import { getGuildTextLanguage } from "../i18n/runtime.js";
import { v2Components } from "../discord/ui.js";

export const antiRaidCommand = new SlashCommandBuilder()
  .setName("anti-raid")
  .setDescription("Enable or disable automatic timeout for new members.")
  .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
  .addSubcommand(s => s.setName("enable").setDescription("Enable anti-raid protection.")
    .addIntegerOption(o => o.setName("minutes").setDescription("Timeout duration (1–40320 minutes)").setMinValue(1).setMaxValue(40320)))
  .addSubcommand(s => s.setName("disable").setDescription("Disable anti-raid protection."))
  .addSubcommand(s => s.setName("status").setDescription("Show anti-raid settings."));

export async function handleAntiRaidCommand(i: ChatInputCommandInteraction): Promise<boolean> {
  if (i.commandName !== "anti-raid") return false;
  if (!i.guild) {
    await i.reply({ content: "This command must be used in a server.", ephemeral: true });
    return true;
  }
  if (!i.memberPermissions?.has(PermissionFlagsBits.ManageGuild)) {
    await i.reply({ content: "You need Manage Server permission.", ephemeral: true });
    return true;
  }
  const language = await getGuildTextLanguage(i.guild.id);
  const ar = language === "ar";
  const subcommand = i.options.getSubcommand();
  if (subcommand === "enable") {
    const botMember = await i.guild.members.fetchMe();
    if (!botMember.permissions.has(PermissionFlagsBits.ModerateMembers)) {
      await i.reply({ content: ar ? "البوت محتاج صلاحية Moderate Members." : "The bot needs Moderate Members permission.", ephemeral: true });
      return true;
    }
    const minutes = i.options.getInteger("minutes") ?? 5;
    const config = await setAntiRaidConfig(i.guild.id, { enabled: true, timeoutMinutes: minutes });
    await i.reply(v2Components(ar
      ? `## تم تفعيل Anti-Raid\nأي عضو جديد يدخل أثناء تفعيل الحماية هياخد تايم أوت لمدة **${config.timeoutMinutes} دقيقة**. مالك السيرفر والإدارة بصلاحية Administrator مستثنون.`
      : `## Anti-Raid enabled\nEvery new member joining while protection is enabled will receive a **${config.timeoutMinutes}-minute timeout**. The server owner and Administrators are exempt.`));
    return true;
  }
  if (subcommand === "disable") {
    await setAntiRaidConfig(i.guild.id, { enabled: false });
    await i.reply(v2Components(ar ? "## تم إيقاف Anti-Raid\nالأعضاء الجدد مش هياخدوا تايم أوت تلقائي." : "## Anti-Raid disabled\nNew members will no longer receive an automatic timeout."));
    return true;
  }
  const config = await getAntiRaidConfig(i.guild.id);
  await i.reply(v2Components(ar
    ? `## حالة Anti-Raid\nالحالة: **${config.enabled ? "مفعّل" : "متوقف"}**\nمدة التايم أوت: **${config.timeoutMinutes} دقيقة**`
    : `## Anti-Raid status\nStatus: **${config.enabled ? "Enabled" : "Disabled"}**\nTimeout duration: **${config.timeoutMinutes} minutes**`));
  return true;
}
