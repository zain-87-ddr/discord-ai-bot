import {
  ActionRowBuilder, ButtonBuilder, ButtonStyle, ChannelType, PermissionFlagsBits,
} from "discord.js";
import type { ButtonInteraction, Message, NonThreadGuildBasedChannel } from "discord.js";
import { randomUUID } from "node:crypto";
import type { TournamentStore } from "../storage/tournament-store.js";

type PendingArchive = { ownerId: string; guildId: string; channelIds: string[]; expiresAt: number };
const pending = new Map<string, PendingArchive>();
const tournamentWords = /(?:بطول|tournament|tourneys?)/i;
const archiveWords = /(?:ارشف|أرشف|أرشفة|انقل.*الأرشيف|archive)/i;

function isArchivableChannel(channel: NonThreadGuildBasedChannel): boolean {
  return [
    ChannelType.GuildText, ChannelType.GuildVoice, ChannelType.GuildAnnouncement,
    ChannelType.GuildForum, ChannelType.GuildStageVoice,
  ].includes(channel.type);
}

export function isTournamentArchiveRequest(prompt: string): boolean {
  return tournamentWords.test(prompt) && archiveWords.test(prompt);
}

export async function createTournamentArchivePreview(message: Message, store: TournamentStore): Promise<void> {
  const guild = message.guild;
  if (!guild) return;
  if (!message.member?.permissions.has(PermissionFlagsBits.Administrator)) {
    await message.reply({ content: "إدارة وأرشفة قنوات البطولات متاحة لمديري السيرفر فقط.", allowedMentions: { repliedUser: false } });
    return;
  }

  const config = store.getConfig(guild.id);
  const protectedIds = new Set([config?.registrationChannelId, config?.reviewChannelId].filter((id): id is string => Boolean(id)));
  const channels = await guild.channels.fetch();
  const all = [...channels.values()].filter((channel): channel is NonThreadGuildBasedChannel => Boolean(channel));
  const categories = all.filter((channel) => channel.type === ChannelType.GuildCategory);
  const candidates = all.filter((channel) => {
    if (!isArchivableChannel(channel) || protectedIds.has(channel.id)) return false;
    if (channel.parentId && all.find((item) => item.id === channel.parentId)?.name && tournamentWords.test(all.find((item) => item.id === channel.parentId)!.name)) return true;
    return tournamentWords.test(channel.name);
  }).slice(0, 20);

  if (!candidates.length) {
    await message.reply({ content: "ملقتش قنوات واضحة تخص البطولات القديمة. مفيش أي تغيير اتعمل.", allowedMentions: { repliedUser: false } });
    return;
  }

  const id = randomUUID();
  pending.set(id, { ownerId: message.author.id, guildId: guild.id, channelIds: candidates.map((channel) => channel.id), expiresAt: Date.now() + 5 * 60_000 });
  while (pending.size > 100) {
    const oldest = pending.keys().next().value;
    if (!oldest) break;
    pending.delete(oldest);
  }

  const lines = candidates.map((channel) => {
    const parent = categories.find((category) => category.id === channel.parentId);
    const type = channel.type === ChannelType.GuildVoice || channel.type === ChannelType.GuildStageVoice ? "🔊" : "#";
    return `• ${type} **${channel.name}**${parent ? ` — ${parent.name}` : ""}`;
  });
  const row = new ActionRowBuilder<ButtonBuilder>().addComponents(
    new ButtonBuilder().setCustomId(`tourney-archive:confirm:${id}`).setLabel("أرشف القنوات دي").setStyle(ButtonStyle.Success),
    new ButtonBuilder().setCustomId(`tourney-archive:cancel:${id}`).setLabel("إلغاء").setStyle(ButtonStyle.Secondary),
  );
  await message.reply({
    content: `**القنوات المرشحة للأرشفة (${candidates.length})**\n${lines.join("\n")}\n\nمش هحذف أي قناة نهائيًا. لو وافقت، هأنقل القنوات دي لتصنيف **Archived Tournaments** مع الحفاظ على صلاحيات كل قناة. القنوات الحالية المستخدمة للتسجيل ومراجعة الطلبات مستثناة. راجع القائمة قبل الموافقة.`,
    components: [row],
    allowedMentions: { repliedUser: false },
  });
}

export async function handleTournamentArchiveInteraction(interaction: ButtonInteraction): Promise<boolean> {
  if (!interaction.customId.startsWith("tourney-archive:")) return false;
  const [, action, id] = interaction.customId.split(":");
  const item = pending.get(id ?? "");
  if (!item || item.expiresAt < Date.now()) {
    if (id) pending.delete(id);
    await interaction.update({ content: "انتهت صلاحية قائمة الأرشفة. ابعت الطلب من جديد.", components: [] });
    return true;
  }
  if (interaction.user.id !== item.ownerId) {
    await interaction.reply({ content: "صاحب الطلب فقط يقدر يوافق أو يلغي.", ephemeral: true });
    return true;
  }
  if (!interaction.guild || interaction.guild.id !== item.guildId || !interaction.memberPermissions?.has(PermissionFlagsBits.Administrator)) {
    await interaction.reply({ content: "أرشفة القنوات متاحة لمدير السيرفر فقط.", ephemeral: true });
    return true;
  }
  if (action === "cancel") {
    pending.delete(id!);
    await interaction.update({ content: "تم إلغاء الأرشفة. مفيش أي تغيير اتعمل.", components: [] });
    return true;
  }
  if (action !== "confirm") return false;
  await interaction.deferUpdate();
  const guild = interaction.guild;
  const bot = guild.members.me;
  if (!bot?.permissions.has(PermissionFlagsBits.ManageChannels)) {
    pending.delete(id!);
    await interaction.editReply({ content: "البوت محتاج صلاحية Manage Channels عشان ينقل القنوات للأرشيف.", components: [] });
    return true;
  }
  try {
    let archive = (await guild.channels.fetch()).find((channel) => channel?.type === ChannelType.GuildCategory && channel.name.toLowerCase() === "archived tournaments");
    if (!archive) {
      archive = await guild.channels.create({ name: "Archived Tournaments", type: ChannelType.GuildCategory, reason: `Tournament archive requested by ${interaction.user.tag}` });
    }
    let moved = 0;
    const skipped: string[] = [];
    for (const channelId of item.channelIds) {
      const channel = await guild.channels.fetch(channelId).catch(() => null) as NonThreadGuildBasedChannel | null;
      if (!channel || !isArchivableChannel(channel)) { skipped.push(channelId); continue; }
      await channel.setParent(archive.id, { lockPermissions: false, reason: `Tournament archive approved by ${interaction.user.tag}` });
      moved++;
    }
    pending.delete(id!);
    await interaction.editReply({ content: `تمت الأرشفة: نقلت **${moved}** قناة إلى <#${archive.id}> مع الحفاظ على صلاحياتها.${skipped.length ? `\nاتخطيت ${skipped.length} قناة لأنها لم تعد متاحة.` : ""} مفيش أي قناة اتحذفت نهائيًا.`, components: [] });
  } catch (error) {
    pending.delete(id!);
    const detail = error instanceof Error ? error.message.slice(0, 300) : "Unknown error";
    await interaction.editReply({ content: `الأرشفة وقفت بسبب خطأ: ${detail}. راجع القنوات؛ ممكن بعضها يكون اتنقل بالفعل.`, components: [] });
  }
  return true;
}
