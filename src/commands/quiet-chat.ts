import { PermissionFlagsBits, SlashCommandBuilder, type ChatInputCommandInteraction } from "discord.js";
import { getQuietChatConfig, setQuietChatConfig } from "../community/quiet-chat-store.js";
import { getGuildTextLanguage } from "../i18n/runtime.js";
import { v2Components } from "../discord/ui.js";

export const quietChatCommand = new SlashCommandBuilder()
  .setName("quiet-chat")
  .setDescription("Control occasional reminders when the server chat is quiet.")
  .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
  .addSubcommand(s => s.setName("enable").setDescription("Enable quiet-chat reminders."))
  .addSubcommand(s => s.setName("disable").setDescription("Disable quiet-chat reminders."))
  .addSubcommand(s => s.setName("status").setDescription("Show quiet-chat reminder status."));

export async function handleQuietChatCommand(i: ChatInputCommandInteraction): Promise<boolean> {
  if (i.commandName !== "quiet-chat") return false;
  if (!i.guild || !i.memberPermissions?.has(PermissionFlagsBits.ManageGuild)) {
    await i.reply({ content: "You need Manage Server permission inside a server.", ephemeral: true });
    return true;
  }
  const ar = await getGuildTextLanguage(i.guild.id) === "ar";
  const sub = i.options.getSubcommand();
  const config = sub === "status" ? await getQuietChatConfig(i.guild.id) : await setQuietChatConfig(i.guild.id, sub === "enable");
  await i.reply(v2Components(ar
    ? `## رسائل وقت هدوء الشات\nالحالة: **${config.enabled ? "مفعّلة" : "متوقفة"}**\nالبوت هينتظر 45 دقيقة من غير رسائل، وبعدها ممكن ينشر ذكر، وبحد أقصى مرة كل 6 ساعات.`
    : `## Quiet-chat reminders\nStatus: **${config.enabled ? "Enabled" : "Disabled"}**\nThe bot waits 45 minutes without messages, then may post a reminder, at most once every 6 hours.`));
  return true;
}
