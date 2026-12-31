import { PermissionFlagsBits, SlashCommandBuilder, type ChatInputCommandInteraction } from "discord.js";
import { getBadWordsConfig, setBadWordsConfig } from "../automod/bad-words-store.js";
import { getGuildTextLanguage } from "../i18n/runtime.js";
import { v2Components } from "../discord/ui.js";

export const badWordsCommand = new SlashCommandBuilder()
  .setName("bad-words")
  .setDescription("Manage this server's prohibited words list.")
  .setDefaultMemberPermissions(PermissionFlagsBits.ManageMessages)
  .addSubcommand(s => s.setName("add").setDescription("Add a prohibited word.")
    .addStringOption(o => o.setName("word").setDescription("Word to block").setRequired(true).setMaxLength(80)))
  .addSubcommand(s => s.setName("remove").setDescription("Remove a prohibited word.")
    .addStringOption(o => o.setName("word").setDescription("Word to remove").setRequired(true).setMaxLength(80)))
  .addSubcommand(s => s.setName("list").setDescription("List prohibited words."))
  .addSubcommand(s => s.setName("enable").setDescription("Enable the filter."))
  .addSubcommand(s => s.setName("disable").setDescription("Disable the filter."));

export async function handleBadWordsCommand(i: ChatInputCommandInteraction): Promise<boolean> {
  if (i.commandName !== "bad-words") return false;
  if (!i.guild) {
    await i.reply({ content: "This command must be used in a server.", ephemeral: true });
    return true;
  }
  if (!i.memberPermissions?.has(PermissionFlagsBits.ManageMessages)) {
    await i.reply({ content: "You need Manage Messages permission.", ephemeral: true });
    return true;
  }
  const ar = await getGuildTextLanguage(i.guild.id) === "ar";
  const current = await getBadWordsConfig(i.guild.id);
  const sub = i.options.getSubcommand();
  if (sub === "add" || sub === "remove") {
    const word = i.options.getString("word", true).trim();
    if (!word || /[\r\n]/u.test(word)) {
      await i.reply({ content: ar ? "اكتب كلمة واحدة صحيحة." : "Enter one valid word.", ephemeral: true });
      return true;
    }
    const exists = current.words.some(item => item.toLocaleLowerCase() === word.toLocaleLowerCase());
    if (sub === "add" && !exists) current.words.push(word);
    if (sub === "remove") current.words = current.words.filter(item => item.toLocaleLowerCase() !== word.toLocaleLowerCase());
    const next = await setBadWordsConfig(i.guild.id, current.enabled, current.words);
    await i.reply(v2Components(sub === "add"
      ? (ar ? `## تمت إضافة الكلمة\nالقائمة فيها دلوقتي **${next.words.length}** كلمة.` : `## Word added\nThe list now contains **${next.words.length}** words.`)
      : (ar ? `## تم تحديث القائمة\nالقائمة فيها دلوقتي **${next.words.length}** كلمة.` : `## List updated\nThe list now contains **${next.words.length}** words.`)));
    return true;
  }
  if (sub === "enable" || sub === "disable") {
    const next = await setBadWordsConfig(i.guild.id, sub === "enable", current.words);
    await i.reply(v2Components(ar
      ? `## فلتر الكلمات الممنوعة ${next.enabled ? "مفعّل" : "متوقف"}\nعدد الكلمات: **${next.words.length}**`
      : `## Bad words filter ${next.enabled ? "enabled" : "disabled"}\nBlocked words: **${next.words.length}**`));
    return true;
  }
  const words = current.words.slice(0, 40);
  const listContent = ar
    ? `## الكلمات الممنوعة (${current.words.length})\n${words.length ? words.map(word => `• ${word}`).join("\n") : "القائمة فاضية."}${current.words.length > words.length ? "\n… وفي كلمات تانية." : ""}`
    : `## Prohibited words (${current.words.length})\n${words.length ? words.map(word => `• ${word}`).join("\n") : "The list is empty."}${current.words.length > words.length ? "\n… more words omitted." : ""}`;
  await i.reply({ ...v2Components(listContent), ephemeral: true });
  return true;
}
