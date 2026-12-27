import {
  ActionRowBuilder, ButtonBuilder, ButtonStyle, ChannelType, ContainerBuilder,
  MessageFlags, PermissionFlagsBits, SeparatorBuilder, TextDisplayBuilder,
} from "discord.js";
import type { ButtonInteraction, NonThreadGuildBasedChannel, Message, Role } from "discord.js";
import { randomUUID } from "node:crypto";
import type { TournamentStore } from "../storage/tournament-store.js";

type PendingDelete = {
  ownerId: string;
  guildId: string;
  channelIds: string[];
  roleIds: string[];
  expiresAt: number;
};
const pending = new Map<string, PendingDelete>();
const tournamentWords = /(?:بطول|tournament|tourneys?)/i;
const deleteWords = /(?:احذف|حذف|امسح|مسح|شيل|delete|remove)/i;

function isDeletableChannel(channel: NonThreadGuildBasedChannel): boolean {
  return [
    ChannelType.GuildText, ChannelType.GuildVoice, ChannelType.GuildAnnouncement,
    ChannelType.GuildForum, ChannelType.GuildStageVoice,
  ].includes(channel.type);
}

function previewContainer(channelLines: string[], roleLines: string[], id: string): ContainerBuilder[] {
  const container = new ContainerBuilder()
    .addTextDisplayComponents(new TextDisplayBuilder().setContent("# 🧹 مراجعة الحذف"))
    .addSeparatorComponents(new SeparatorBuilder())
    .addTextDisplayComponents(new TextDisplayBuilder().setContent(
      `**القنوات المرشحة (${channelLines.length})**\n${channelLines.length ? channelLines.join("\n") : "لا توجد قنوات"}\n\n**الرولات المرشحة (${roleLines.length})**\n${roleLines.length ? roleLines.join("\n") : "لا توجد رولات"}`
    ))
    .addSeparatorComponents(new SeparatorBuilder())
    .addTextDisplayComponents(new TextDisplayBuilder().setContent(
      "⚠️ **تنبيه:** الحذف نهائي. حذف الرول يزيلها من كل الأعضاء الحاملين لها. لن يتم حذف القنوات والرولات النشطة المحمية أو أي عنصر غير ظاهر في القائمة. راجع كل عنصر قبل الموافقة."
    ))
    .addActionRowComponents(new ActionRowBuilder<ButtonBuilder>().addComponents(
      new ButtonBuilder().setCustomId(`tourney-delete:confirm:${id}`).setLabel("موافقة على الحذف").setStyle(ButtonStyle.Danger),
      new ButtonBuilder().setCustomId(`tourney-delete:cancel:${id}`).setLabel("إلغاء").setStyle(ButtonStyle.Secondary),
    ));
  return [container];
}

export function isTournamentDeleteRequest(prompt: string): boolean {
  return tournamentWords.test(prompt) && deleteWords.test(prompt);
}

export async function createTournamentDeletePreview(message: Message, store: TournamentStore): Promise<void> {
  const guild = message.guild;
  if (!guild) return;
  if (!message.member?.permissions.has(PermissionFlagsBits.Administrator)) {
    const c = new ContainerBuilder().addTextDisplayComponents(new TextDisplayBuilder().setContent("⛔ حذف عناصر السيرفر متاح لمديري السيرفر فقط."));
    await message.reply({ components: [c], flags: MessageFlags.IsComponentsV2, allowedMentions: { repliedUser: false } });
    return;
  }

  const config = store.getConfig(guild.id);
  const protectedChannels = new Set([config?.registrationChannelId, config?.reviewChannelId].filter((v): v is string => Boolean(v)));
  const protectedRoles = new Set([config?.participantRoleId].filter((v): v is string => Boolean(v)));
  const [channelCollection, roleCollection] = await Promise.all([guild.channels.fetch(), guild.roles.fetch()]);
  const channels = [...channelCollection.values()].filter((channel): channel is NonThreadGuildBasedChannel => Boolean(channel));
  const roles = [...roleCollection.values()].filter((role): role is Role => Boolean(role));
  const categories = channels.filter((channel) => channel.type === ChannelType.GuildCategory);
  const candidateChannels = channels.filter((channel) => {
    if (!isDeletableChannel(channel) || protectedChannels.has(channel.id)) return false;
    const parent = categories.find((category) => category.id === channel.parentId);
    return tournamentWords.test(channel.name) || Boolean(parent && tournamentWords.test(parent.name));
  }).slice(0, 20);
  const botHighest = guild.members.me?.roles.highest.position ?? -1;
  const candidateRoles = roles.filter((role) =>
    role.id !== guild.roles.everyone.id &&
    !role.managed &&
    !protectedRoles.has(role.id) &&
    role.position < botHighest &&
    tournamentWords.test(role.name)
  ).slice(0, 20);

  if (!candidateChannels.length && !candidateRoles.length) {
    const c = new ContainerBuilder().addTextDisplayComponents(new TextDisplayBuilder().setContent(
      "# لا توجد عناصر مرشحة\nلم أجد قنوات أو رولات بأسماء واضحة تخص البطولات القديمة. لم يتم إجراء أي تغيير."
    ));
    await message.reply({ components: [c], flags: MessageFlags.IsComponentsV2, allowedMentions: { repliedUser: false } });
    return;
  }

  const id = randomUUID();
  pending.set(id, {
    ownerId: message.author.id,
    guildId: guild.id,
    channelIds: candidateChannels.map((channel) => channel.id),
    roleIds: candidateRoles.map((role) => role.id),
    expiresAt: Date.now() + 5 * 60_000,
  });
  while (pending.size > 100) {
    const oldest = pending.keys().next().value;
    if (!oldest) break;
    pending.delete(oldest);
  }

  const channelLines = candidateChannels.map((channel) => {
    const parent = categories.find((category) => category.id === channel.parentId);
    const icon = channel.type === ChannelType.GuildVoice || channel.type === ChannelType.GuildStageVoice ? "🔊" : "#";
    return `• ${icon} **${channel.name}**${parent ? ` — ${parent.name}` : ""}`;
  });
  const roleLines = candidateRoles.map((role) => `• 🎭 **${role.name}**`);
  await message.reply({
    components: previewContainer(channelLines, roleLines, id),
    flags: MessageFlags.IsComponentsV2,
    allowedMentions: { parse: [] },
  });
}

export async function handleTournamentDeleteInteraction(interaction: ButtonInteraction): Promise<boolean> {
  if (!interaction.customId.startsWith("tourney-delete:")) return false;
  const [, action, id] = interaction.customId.split(":");
  const item = pending.get(id ?? "");
  if (!item || item.expiresAt < Date.now()) {
    if (id) pending.delete(id);
    const c = new ContainerBuilder().addTextDisplayComponents(new TextDisplayBuilder().setContent("انتهت صلاحية قائمة الحذف. ابعت الطلب من جديد."));
    await interaction.update({ components: [c], flags: MessageFlags.IsComponentsV2 });
    return true;
  }
  if (interaction.user.id !== item.ownerId) {
    const c = new ContainerBuilder().addTextDisplayComponents(new TextDisplayBuilder().setContent("صاحب الطلب فقط يقدر يوافق أو يلغي."));
    await interaction.reply({ components: [c], flags: MessageFlags.IsComponentsV2 | MessageFlags.Ephemeral });
    return true;
  }
  if (!interaction.guild || interaction.guild.id !== item.guildId || !interaction.memberPermissions?.has(PermissionFlagsBits.Administrator)) {
    const c = new ContainerBuilder().addTextDisplayComponents(new TextDisplayBuilder().setContent("الحذف متاح لمدير السيرفر فقط."));
    await interaction.reply({ components: [c], flags: MessageFlags.IsComponentsV2 | MessageFlags.Ephemeral });
    return true;
  }
  if (action === "cancel") {
    pending.delete(id!);
    const c = new ContainerBuilder().addTextDisplayComponents(new TextDisplayBuilder().setContent("تم إلغاء العملية. لم يتم حذف أي عنصر."));
    await interaction.update({ components: [c], flags: MessageFlags.IsComponentsV2 });
    return true;
  }
  if (action !== "confirm") return false;

  await interaction.deferUpdate();
  pending.delete(id!);
  const guild = interaction.guild;
  const bot = guild.members.me;
  if (!bot?.permissions.has(PermissionFlagsBits.ManageChannels) || !bot.permissions.has(PermissionFlagsBits.ManageRoles)) {
    const c = new ContainerBuilder().addTextDisplayComponents(new TextDisplayBuilder().setContent("البوت يحتاج صلاحيات Manage Channels وManage Roles."));
    await interaction.editReply({ components: [c], flags: MessageFlags.IsComponentsV2 });
    return true;
  }

  let deletedChannels = 0;
  let deletedRoles = 0;
  const skipped: string[] = [];
  for (const channelId of item.channelIds) {
    const channel = await guild.channels.fetch(channelId).catch(() => null) as NonThreadGuildBasedChannel | null;
    if (!channel || !isDeletableChannel(channel)) { skipped.push(`قناة ${channelId}`); continue; }
    try {
      await channel.delete(`Old tournament cleanup approved by ${interaction.user.tag}`);
      deletedChannels++;
    } catch { skipped.push(`قناة ${channel.name}`); }
  }
  for (const roleId of item.roleIds) {
    const role = await guild.roles.fetch(roleId).catch(() => null);
    if (!role || role.managed || role.id === guild.roles.everyone.id || role.position >= bot.roles.highest.position) {
      skipped.push(`رول ${roleId}`); continue;
    }
    try {
      await role.delete(`Old tournament cleanup approved by ${interaction.user.tag}`);
      deletedRoles++;
    } catch { skipped.push(`رول ${role.name}`); }
  }

  const result = new ContainerBuilder()
    .addTextDisplayComponents(new TextDisplayBuilder().setContent("# 🧹 نتيجة تنظيف البطولات"))
    .addSeparatorComponents(new SeparatorBuilder())
    .addTextDisplayComponents(new TextDisplayBuilder().setContent(
      `تم حذف **${deletedChannels}** قناة و**${deletedRoles}** رول.${skipped.length ? `\n\n**عناصر لم تُحذف (${skipped.length}):**\n${skipped.slice(0, 15).map((v) => `• ${v}`).join("\n")}` : ""}`
    ));
  await interaction.editReply({ components: [result], flags: MessageFlags.IsComponentsV2 });
  return true;
}
