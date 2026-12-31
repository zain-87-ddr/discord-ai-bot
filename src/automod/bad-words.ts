import { Events, PermissionFlagsBits, type Client, type Message } from "discord.js";
import { getBadWordsConfig } from "./bad-words-store.js";
import { addWarning } from "../warnings/store.js";
import { sendAutoModLog } from "../logs/index.js";
import { getGuildTextLanguage } from "../i18n/runtime.js";

function normalize(value: string): string {
  return value.normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .replace(/[\u0640\u200B-\u200F\uFEFF]/gu, "")
    .replace(/[أإآ]/gu, "ا")
    .replace(/ى/gu, "ي")
    .toLocaleLowerCase();
}
export function matchesWord(content: string, word: string): boolean {
  const normalizedWord = normalize(word.trim());
  const normalizedContent = normalize(content);
  if (!normalizedWord) return false;
  const escaped = normalizedWord.replace(/[.*+?^\${}()|[\]\\]/g, "\\$&");
  return new RegExp("(^|[^\\p{L}\\p{N}_])" + escaped + "($|[^\\p{L}\\p{N}_])", "u").test(normalizedContent);
}
async function handleBadWords(message: Message): Promise<void> {
  if (!message.guild || message.channel.isDMBased() || message.author.bot || !message.content) return;
  const member = message.member ?? await message.guild.members.fetch(message.author.id).catch(() => null);
  if (!member) return;
  const config = await getBadWordsConfig(message.guild.id);
  if (!config.enabled || !config.words.length || !config.words.some(word => matchesWord(message.content, word))) return;

  const botMember = message.guild.members.me ?? await message.guild.members.fetchMe();
  if (member.id === message.guild.ownerId ||
      member.permissions.has(PermissionFlagsBits.Administrator) ||
      !botMember.permissions.has(PermissionFlagsBits.ModerateMembers) ||
      botMember.roles.highest.comparePositionTo(member.roles.highest) <= 0) return;

  const reason = "Automatic moderation: prohibited word detected";
  let deleted = false;
  if (botMember.permissionsIn(message.channel).has(PermissionFlagsBits.ManageMessages)) {
    try {
      await message.delete();
      deleted = true;
    } catch (error) {
      console.warn("Bad-words message deletion failed:", error);
    }
  }
  await addWarning(message.guild.id, member.id, message.client.user?.id ?? "automod", reason);
  await member.timeout(60_000, reason);

  const language = await getGuildTextLanguage(message.guild.id);
  if (message.channel.isSendable()) {
    const notice = language === "ar"
      ? (deleted ? "تم حذف الرسالة" : "لم أستطع حذف الرسالة لعدم توفر صلاحية الحذف") + "، وتم تسجيل تحذير وتطبيق تايم أوت لمدة دقيقة على " + member.toString() + " بسبب كلمة ممنوعة."
      : (deleted ? "Message deleted" : "Message could not be deleted because the bot lacks channel permission") + "; a warning and a one-minute timeout were applied to " + member.toString() + " for a prohibited word.";
    await message.channel.send({ content: notice, allowedMentions: { users: [member.id], parse: [] } });
  }
  await sendAutoModLog(message.guild, member.toString(), "Bad Words", "Warning + 1 minute timeout", reason, message.channel.toString());
}
export function registerBadWords(client: Client): void {
  client.on(Events.MessageCreate, message => {
    void handleBadWords(message).catch(error => console.error("Bad-words automod error:", error));
  });
}
