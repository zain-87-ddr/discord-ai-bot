import type { Message } from "discord.js";
const lastReply = new Map<string, number>();
const GREETING_PATTERNS: Array<{ pattern: RegExp; reply: string }> = [
  { pattern: /^(?:السلام عليكم|سلام عليكم|السلامعليكم)[!.؟\s]*$/iu, reply: "وعليكم السلام ورحمة الله وبركاته." },
  { pattern: /^(?:هلا|هلا والله|هلاو|يا هلا|مرحبا|مرحباً)[!.؟\s]*$/iu, reply: "منوّر السيرفر!" },
  { pattern: /^(?:صباح الخير)[!.؟\s]*$/iu, reply: "صباح النور!" },
  { pattern: /^(?:مساء الخير)[!.؟\s]*$/iu, reply: "مساء النور!" },
  { pattern: /^(?:hi|hello|hey)[!.?\s]*$/iu, reply: "Hey! Welcome in." },
];
export async function handleSimpleGreeting(message: Message): Promise<boolean> {
  if (!message.guild || message.author.bot || message.content.length > 60 || message.mentions.users.size > 0) return false;
  const normalized = message.content.trim().replace(/\s+/gu, " ");
  const match = GREETING_PATTERNS.find(item => item.pattern.test(normalized));
  if (!match) return false;
  const key = `${message.guild.id}:${message.author.id}`;
  const now = Date.now();
  if (now - (lastReply.get(key) ?? 0) < 90_000) return true;
  lastReply.set(key, now);
  await message.reply({ content: match.reply, allowedMentions: { repliedUser: true, parse: [] } });
  return true;
}
