import {
  ActionRowBuilder, ButtonBuilder, ButtonStyle, ChannelType, ContainerBuilder, EmbedBuilder,
  MessageFlags, ModalBuilder, PermissionFlagsBits, SeparatorBuilder, SlashCommandBuilder, TextDisplayBuilder,
  TextInputBuilder, TextInputStyle,
} from "discord.js";
import type { ButtonInteraction, ChatInputCommandInteraction, Client, Interaction, Message, ModalSubmitInteraction, TextChannel } from "discord.js";
import { randomUUID } from "node:crypto";
import { TournamentStore, type TournamentConfig } from "../storage/tournament-store.js";

export const tournamentCommands = [
  new SlashCommandBuilder()
    .setName("tournament_setup")
    .setDescription("Create or update tournament registration.")
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    .addStringOption(o => o.setName("title").setDescription("Tournament name").setRequired(true).setMaxLength(100))
    .addChannelOption(o => o.setName("registration_channel").setDescription("Where players apply").addChannelTypes(ChannelType.GuildText).setRequired(true))
    .addChannelOption(o => o.setName("review_channel").setDescription("Private staff review channel").addChannelTypes(ChannelType.GuildText).setRequired(true))
    .addRoleOption(o => o.setName("participant_role").setDescription("Role granted after approval").setRequired(true))
    .addStringOption(o => o.setName("description").setDescription("Tournament details and rules").setRequired(true).setMaxLength(1500)),
  new SlashCommandBuilder()
    .setName("tournament_close")
    .setDescription("Close tournament registration.")
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator),
  new SlashCommandBuilder()
    .setName("tournament_open")
    .setDescription("Reopen tournament registration.")
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator),
  new SlashCommandBuilder()
    .setName("tournament_stats")
    .setDescription("Show tournament application statistics.")
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator),
];

function applicationModal(guildId: string): ModalBuilder {
  const modal = new ModalBuilder().setCustomId(`tourney:submit:${guildId}`).setTitle("Tournament application");
  const player = new TextInputBuilder().setCustomId("player_name").setLabel("Your name / team name").setStyle(TextInputStyle.Short).setRequired(true).setMaxLength(60);
  const game = new TextInputBuilder().setCustomId("game_name").setLabel("In-game username").setStyle(TextInputStyle.Short).setRequired(true).setMaxLength(60);
  const extra = new TextInputBuilder().setCustomId("extra").setLabel("Extra information (optional)").setStyle(TextInputStyle.Paragraph).setRequired(false).setMaxLength(400);
  modal.addComponents(
    new ActionRowBuilder<TextInputBuilder>().addComponents(player),
    new ActionRowBuilder<TextInputBuilder>().addComponents(game),
    new ActionRowBuilder<TextInputBuilder>().addComponents(extra),
  );
  return modal;
}

function registrationMessage(config: TournamentConfig, stats: {pending:number;accepted:number;rejected:number}): {components: ContainerBuilder[]; flags: MessageFlags.IsComponentsV2} {
  const container = new ContainerBuilder()
    .addTextDisplayComponents(
      new TextDisplayBuilder().setContent(`# 🏆 ${config.title}\n${config.description}`)
    )
    .addSeparatorComponents(new SeparatorBuilder())
    .addTextDisplayComponents(
      new TextDisplayBuilder().setContent(
        `**حالة التسجيل:** ${config.status === "open" ? "مفتوح" : "مغلق"}\n**الطلبات:** ${stats.pending + stats.accepted}\n\nاضغط على زر **قدّم الآن** لملء استمارة البطولة، أو ابعت للبوت في الخاص: \`تقديم\`.`
      )
    )
    .addSeparatorComponents(new SeparatorBuilder())
    .addActionRowComponents(
      new ActionRowBuilder<ButtonBuilder>().addComponents(
        new ButtonBuilder()
          .setCustomId(`tourney:apply:${config.guildId}`)
          .setLabel("قدّم الآن")
          .setEmoji("📝")
          .setStyle(ButtonStyle.Success)
          .setDisabled(config.status !== "open"),
      ),
    );
  return { components: [container], flags: MessageFlags.IsComponentsV2 };
}

async function publishRegistration(channel: TextChannel, config: TournamentConfig, store: TournamentStore): Promise<void> {
  const sent = registrationMessage(config, store.count(config.guildId));
  await channel.send({ ...sent, allowedMentions: { parse: [] } });
}

async function handleSetup(interaction: ChatInputCommandInteraction, store: TournamentStore): Promise<void> {
  if (!interaction.guild || !interaction.memberPermissions?.has(PermissionFlagsBits.Administrator)) {
    await interaction.reply({ content: "الأمر ده لمدير السيرفر فقط.", flags: MessageFlags.Ephemeral }); return;
  }
  const registration = interaction.options.getChannel("registration_channel", true);
  const review = interaction.options.getChannel("review_channel", true);
  const role = interaction.options.getRole("participant_role", true);
  if (registration.type !== ChannelType.GuildText || review.type !== ChannelType.GuildText) {
    await interaction.reply({ content: "اختار قنوات نصية عادية.", flags: MessageFlags.Ephemeral }); return;
  }
  if (role.managed || role.id === interaction.guild.roles.everyone.id) {
    await interaction.reply({ content: "الرول المختارة غير صالحة. اختار رول عادية مخصصة للمشاركين.", flags: MessageFlags.Ephemeral }); return;
  }
  const bot = interaction.guild.members.me;
  if (!bot?.permissions.has(PermissionFlagsBits.ManageRoles) || !bot.permissions.has(PermissionFlagsBits.SendMessages) || !bot.permissions.has(PermissionFlagsBits.EmbedLinks)) {
    await interaction.reply({ content: "البوت محتاج Manage Roles وSend Messages وEmbed Links.", flags: MessageFlags.Ephemeral }); return;
  }
  if (role.position >= bot.roles.highest.position) {
    await interaction.reply({ content: "حرّك رول البوت فوق رول المشاركين في ترتيب الرولات، وبعدها جرّب تاني.", flags: MessageFlags.Ephemeral }); return;
  }
  const config = store.setConfig({
    guildId: interaction.guild.id,
    title: interaction.options.getString("title", true),
    description: interaction.options.getString("description", true),
    registrationChannelId: registration.id,
    reviewChannelId: review.id,
    participantRoleId: role.id,
  });
  await publishRegistration(registration as TextChannel, config, store);
  await interaction.reply({ content: `تم تجهيز التسجيل لبطولة **${config.title}** ونشر رسالة التقديم في <#${registration.id}>. التقديم متاح من الزر أو الخاص.`, flags: MessageFlags.Ephemeral });
}

async function openApplicationModal(interaction: ButtonInteraction, guildId: string, store: TournamentStore): Promise<void> {
  const config = store.getConfig(guildId);
  if (!config || config.status !== "open") {
    await interaction.reply({ content: "التقديم للبطولة دي مقفول حاليًا.", flags: MessageFlags.Ephemeral }); return;
  }
  if (interaction.guildId !== guildId) {
    await interaction.reply({ content: "استخدم زر التقديم داخل السيرفر أو ابعت تقديم للبوت في الخاص.", flags: MessageFlags.Ephemeral }); return;
  }
  await interaction.showModal(applicationModal(guildId));
}

async function handleModal(interaction: ModalSubmitInteraction, store: TournamentStore, client: Client): Promise<void> {
  const guildId = interaction.customId.split(":")[2];
  if (!guildId) return;
  const config = store.getConfig(guildId);
  if (!config || config.status !== "open") {
    await interaction.reply({ content: "التقديم اتقفل أو البطولة مش متاحة حاليًا.", flags: MessageFlags.Ephemeral }); return;
  }
  try {
    const guild = await client.guilds.fetch(guildId);
    await guild.members.fetch(interaction.user.id);
  } catch {
    await interaction.reply({ content: "لازم تكون عضو في سيرفر البطولة عشان تقدم.", flags: MessageFlags.Ephemeral }); return;
  }
  const playerName = interaction.fields.getTextInputValue("player_name").trim();
  const gameName = interaction.fields.getTextInputValue("game_name").trim();
  const extra = interaction.fields.getTextInputValue("extra").trim();
  if (!playerName || !gameName) {
    await interaction.reply({ content: "اكتب اسمك واسمك داخل اللعبة.", flags: MessageFlags.Ephemeral }); return;
  }
  const applicationId = randomUUID();
  try {
    store.createApplication({ id: applicationId, guildId, userId: interaction.user.id, playerName, gameName, extra });
  } catch {
    await interaction.reply({ content: "عندك طلب تسجيل بالفعل في البطولة دي. لو محتاج تعدّله، تواصل مع المنظم.", flags: MessageFlags.Ephemeral }); return;
  }

  const reviewChannel = await client.channels.fetch(config.reviewChannelId).catch(() => null);
  if (!reviewChannel?.isTextBased() || !("send" in reviewChannel)) {
    store.setApplicationStatus(applicationId, "rejected");
    await interaction.reply({ content: "حصلت مشكلة في قناة مراجعة الطلبات. كلم المنظم؛ الطلب لم يكتمل.", flags: MessageFlags.Ephemeral }); return;
  }
  const embed = new EmbedBuilder()
    .setTitle("New tournament application")
    .setDescription(`Tournament: **${config.title}**\nApplicant: <@${interaction.user.id}> (${interaction.user.tag})`)
    .addFields(
      { name: "Player / team", value: playerName },
      { name: "In-game username", value: gameName },
      { name: "Extra information", value: extra || "—" },
    )
    .setFooter({ text: `Application ID: ${applicationId}` });
  const row = new ActionRowBuilder<ButtonBuilder>().addComponents(
    new ButtonBuilder().setCustomId(`tourney:review:accept:${applicationId}`).setLabel("Accept").setStyle(ButtonStyle.Success),
    new ButtonBuilder().setCustomId(`tourney:review:reject:${applicationId}`).setLabel("Reject").setStyle(ButtonStyle.Danger),
  );
  await reviewChannel.send({ embeds: [embed], components: [row], allowedMentions: { users: [] } });
  await interaction.reply({ content: `تم استلام طلبك لبطولة **${config.title}**. هيوصلك رد بعد مراجعة المنظم.`, flags: MessageFlags.Ephemeral });
}

async function reviewApplication(interaction: ButtonInteraction, store: TournamentStore, client: Client, action: "accept" | "reject", applicationId: string): Promise<void> {
  if (!interaction.guild || !interaction.memberPermissions?.has(PermissionFlagsBits.Administrator)) {
    await interaction.reply({ content: "مراجعة طلبات البطولة متاحة لمديري السيرفر فقط.", flags: MessageFlags.Ephemeral }); return;
  }
  const application = store.getApplication(applicationId);
  if (!application || application.guildId !== interaction.guild.id || application.status !== "pending") {
    await interaction.reply({ content: "الطلب ده اتراجع بالفعل أو مش موجود.", flags: MessageFlags.Ephemeral }); return;
  }
  const config = store.getConfig(application.guildId);
  if (!config) { await interaction.reply({ content: "إعدادات البطولة مش موجودة.", flags: MessageFlags.Ephemeral }); return; }
  if (action === "accept") {
    try {
      const member = await interaction.guild.members.fetch(application.userId);
      await member.roles.add(config.participantRoleId, `Tournament application approved by ${interaction.user.tag}`);
    } catch {
      await interaction.reply({ content: "مش قادر أضيف رول المشارك. تأكد إن البوت فوق الرول وإن اللاعب لسه في السيرفر.", flags: MessageFlags.Ephemeral }); return;
    }
  }
  store.setApplicationStatus(applicationId, action === "accept" ? "accepted" : "rejected");
  await interaction.update({ content: `Application ${action === "accept" ? "accepted" : "rejected"} by <@${interaction.user.id}>.`, embeds: interaction.message.embeds, components: [] });
  const user = await client.users.fetch(application.userId).catch(() => null);
  if (user) await user.send(action === "accept"
    ? `تم قبول طلبك في بطولة **${config.title}**، وخدت رول المشارك في السيرفر.`
    : `تم رفض طلبك في بطولة **${config.title}**. تواصل مع المنظم لو محتاج تعرف التفاصيل.`).catch(() => undefined);
}

export async function handleTournamentInteraction(interaction: Interaction, store: TournamentStore, client: Client): Promise<boolean> {
  if (interaction.isChatInputCommand()) {
    if (interaction.commandName === "tournament_setup") { await handleSetup(interaction, store); return true; }
    if (interaction.commandName === "tournament_close" || interaction.commandName === "tournament_open") {
      if (!interaction.guild || !interaction.memberPermissions?.has(PermissionFlagsBits.Administrator)) {
        await interaction.reply({ content: "الأمر ده لمدير السيرفر فقط.", flags: MessageFlags.Ephemeral }); return true;
      }
      const status = interaction.commandName === "tournament_open" ? "open" : "closed";
      const config = store.getConfig(interaction.guild.id);
      if (!config) { await interaction.reply({ content: "مفيش بطولة متسجلة. استخدم /tournament_setup الأول.", flags: MessageFlags.Ephemeral }); return true; }
      store.setStatus(interaction.guild.id, status);
      await interaction.reply({ content: status === "open" ? "تم فتح التسجيل. انشر رسالة التقديم من /tournament_setup لو محتاج زر جديد." : "تم إغلاق التسجيل. الطلبات الجديدة هتترفض.", flags: MessageFlags.Ephemeral }); return true;
    }
    if (interaction.commandName === "tournament_stats") {
      if (!interaction.guild || !interaction.memberPermissions?.has(PermissionFlagsBits.Administrator)) {
        await interaction.reply({ content: "الأمر ده لمدير السيرفر فقط.", flags: MessageFlags.Ephemeral }); return true;
      }
      const stats = store.count(interaction.guild.id);
      await interaction.reply({ content: `إحصائيات التسجيل:\n• قيد المراجعة: ${stats.pending}\n• مقبول: ${stats.accepted}\n• مرفوض: ${stats.rejected}`, flags: MessageFlags.Ephemeral }); return true;
    }
  }
  if (interaction.isButton()) {
    const parts = interaction.customId.split(":");
    if (parts[0] === "tourney" && parts[1] === "apply" && parts[2]) {
      await openApplicationModal(interaction, parts[2], store); return true;
    }
    if (parts[0] === "tourney" && parts[1] === "dmapply" && parts[2]) {
      const config = store.getConfig(parts[2]);
      if (!config || config.status !== "open") {
        await interaction.reply({ content: "التسجيل في البطولة دي مقفول.", flags: MessageFlags.Ephemeral }); return true;
      }
      try {
        const guild = await client.guilds.fetch(config.guildId);
        await guild.members.fetch(interaction.user.id);
      } catch {
        await interaction.reply({ content: "لازم تكون عضو في سيرفر البطولة عشان تقدم.", flags: MessageFlags.Ephemeral }); return true;
      }
      await interaction.showModal(applicationModal(config.guildId)); return true;
    }
    if (parts[0] === "tourney" && parts[1] === "review" && (parts[2] === "accept" || parts[2] === "reject") && parts[3]) {
      await reviewApplication(interaction, store, client, parts[2], parts[3]); return true;
    }
  }
  if (interaction.isModalSubmit() && interaction.customId.startsWith("tourney:submit:")) {
    await handleModal(interaction, store, client); return true;
  }
  return false;
}

export async function handleTournamentTextRequest(message: Message, store: TournamentStore, client: Client): Promise<boolean> {
  if (!message.guild || message.author.bot) return false;
  const text = message.content.trim().toLowerCase();
  const asksForRegistrationPost =
    /(?:اعمل|اعملّي|انشئ|أنشئ|جهز|جهّز|انشر|اعرض|حط|ابعت|create|make|post|publish)\s*(?:لي\s*)?(?:رسالة|مسج|ماسيج|message|بوست|منشور)?\s*(?:تقديم|التقديم|تسجيل|التسجيل|application|registration)\s*(?:ل|بتاع|الخاصة)?\s*(?:البطولة|بطولة)?/.test(text) ||
    /(?:رسالة|مسج|ماسيج|message)\s*(?:تقديم|تسجيل)\s*(?:بطولة|البطولة)/.test(text);
  if (!asksForRegistrationPost) return false;
  if (!message.member?.permissions.has(PermissionFlagsBits.Administrator)) {
    await message.reply({ content: "نشر رسالة تقديم البطولة متاح لمديري السيرفر فقط.", allowedMentions: { repliedUser: false } });
    return true;
  }
  const config = store.getConfig(message.guild.id);
  if (!config) {
    await message.reply({ content: "مفيش بطولة متسجلة للسيرفر. جهّزها أولًا باستخدام /tournament_setup.", allowedMentions: { repliedUser: false } });
    return true;
  }
  const mentionedChannel = message.mentions.channels.first();
  const channelId = mentionedChannel?.id ?? config.registrationChannelId;
  const channel = await client.channels.fetch(channelId).catch(() => null);
  if (!channel || channel.type !== ChannelType.GuildText || channel.guildId !== message.guild.id) {
    await message.reply({ content: "مش قادر أوصل لقناة التقديم المحفوظة. راجع إعدادات البطولة باستخدام /tournament_setup.", allowedMentions: { repliedUser: false } });
    return true;
  }
  if (!channel.permissionsFor(client.user!)?.has([PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages])) {
    await message.reply({ content: "البوت محتاج View Channel وSend Messages في قناة التقديم.", allowedMentions: { repliedUser: false } });
    return true;
  }
  const sent = registrationMessage(config, store.count(message.guild.id));
  await channel.send({ ...sent, allowedMentions: { parse: [] } });
  await message.reply({ content: `تم نشر رسالة تقديم **${config.title}** بتصميم Components V2 والزر شغال في <#${channel.id}>.`, allowedMentions: { repliedUser: false } });
  return true;
}

export async function handleTournamentDMMessage(message: Message, store: TournamentStore): Promise<boolean> {
  if (!message.channel.isDMBased() || message.author.bot) return false;
  const content = message.content.trim().toLowerCase();
  if (!["تقديم", "قدم", "apply", "register"].includes(content)) return false;
  const open = store.listOpen();
  if (!open.length) { await message.reply("مفيش بطولات مفتوحة للتقديم حاليًا."); return true; }
  const row = new ActionRowBuilder<ButtonBuilder>();
  for (const config of open.slice(0, 5)) {
    row.addComponents(new ButtonBuilder().setCustomId(`tourney:dmapply:${config.guildId}`).setLabel(config.title.slice(0, 80)).setStyle(ButtonStyle.Primary));
  }
  await message.reply({ content: "اختار البطولة اللي عايز تقدم فيها:", components: [row] });
  return true;
}
