import { Events, PermissionFlagsBits, type Client, type Message } from "discord.js";
import { getBadWordsConfig } from "./bad-words-store.js";
import { addWarning } from "../warnings/store.js";
import { sendAutoModLog } from "../logs/index.ts";

function normalize(value: string) {
  return value.normalize("NFKC").toLocaleLowerCase();
}
export function matchesWord(content: string, word: string) {
  const normalizedWord = normalize(word);
  const normalizedContent = normalize(content);
  if (!normalizedWord) return false;
  const escaped = normalizedWord.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp("(^|[^\\p{L}\\p{N}_])" + escaped + "($|[^\\p{L}\\p{N}_])", "u").test(normalizedContent);
}
async function handleBadWords(message: Message) {
  if (!message.guild || message.channel.isDMBased() || message.author.bot || !message.content) return;
  const member = message.member ?? await message.guild.members.fetch(message.author.id).catch(() => null);
  if (!member) return;
  const config = await getBadWordsConfig(message.guild.id);
  if (!config.enabled || !config.words.length || !config.words.some(word => matchesWord(message.content, word))) return;

  const botMember = message.guild.members.me ?? await message.guild.members.fetchMe();
  if (member.id === message.guild.ownerId ||
      member.permissions.has(PermissionFlagsBits.Administrator) ||
      member.permissions.has(PermissionFlagsBits.ManageMessages) ||
      !botMember.permissions.has(PermissionFlagsBits.ModerateMembers) ||
      !botMember.permissions.has(PermissionFlagsBits.ManageMessages) ||
      botMember.roles.highest.comparePositionTo(member.roles.highest) <= 0) return;

  const reason = "Automatic moderation: prohibited word detected";
  try {
    if (botMember.permissionsIn(message.channel.id).has(PermissionFlagsBits.ManageMessages)) {
      await message.delete();
    }
  } catch (error) {
    console.warn("Bad-words message deletion failed; continuing with moderation action:", error);
  }
  await addWarning(message.guild.id, member.id, message.client.user?.id ?? "automod", reason);
  await member.timeout(60_000, reason);
  if (message.channel.isSendable()) {
    await message.channel.send({ content: `⚠️ ${member} — تم حذف الرسالة وتسجيل تحذير وتطبيق كتم لمدة دقيقة بسبب استخدام كلمة ممنوعة.`, allowedMentions: { users: [member.id] } });
  }
  await sendAutoModLog(message.guild, member.toString(), "Bad Words", "Warning + 1 minute timeout", reason, message.channel.toString());
}
export function registerBadWords(client: Client) {
  client.on(Events.MessageCreate, async message => {
    try { await handleBadWords(message); }
    catch (error) { console.error("Bad-words automod error:", error); }
  });
}
