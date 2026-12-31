// @ts-nocheck
import "dotenv/config";
import { startDashboardApi } from "./dashboard-api.js";
import { Client, Events, GatewayIntentBits, MessageFlags, Partials, PermissionFlagsBits, REST, Routes } from "discord.js";
import { handleRoleSetupInteraction, roleSetupCommands } from "./commands/role-setup.js";
import { handlePingInteraction, pingCommand } from "./commands/ping.js";
import { handleModerationInteraction, moderationCommands } from "./commands/moderation.js";
import { handleTournamentInteraction, handleTournamentDMMessage, handleTournamentTextRequest, tournamentCommands } from "./commands/tournament.js";
import { TournamentStore } from "./storage/tournament-store.js";
import { getConversationRequest } from "./discord/message-intake.js";
import { ConversationRequestGuard } from "./discord/conversation-request-guard.js";
import { handleConversationRequest } from "./ai/conversation-service.js";
import { handleImageRequest } from "./ai/image-tools.js";
import { handleAIActionRequest, isPotentialAIActionRequest } from "./ai/action-agent.js";
import { ConversationContextStore } from "./ai/conversation-context.js";
import { createCloudflareAIProvider } from "./ai/cloudflare-provider.js";
import { RoleConfigStore } from "./storage/role-config-store.js";
import { resolveAdminTier } from "./permissions/role-access.js";
import { createServerPlanPreview, handleServerPlanInteraction, isServerManagementRequest, isServerRulesRequest, publishServerRules } from "./discord/server-manager.js";
import { createTournamentArchivePreview, handleTournamentArchiveInteraction, isTournamentArchiveRequest } from "./discord/tournament-archive.js";
import { createTournamentDeletePreview, handleTournamentDeleteInteraction, isTournamentDeleteRequest } from "./discord/tournament-delete.js";
import { installEmbedPolicy } from "./embeds/system.js";
import { handleEmbedInteraction, embedCommand } from "./commands/embed.js";
import { setupCommand } from "./commands/setup.js";
import { setupLogSystemCommand } from "./commands/setup-log-system.js";
import { setupTicketsCommand } from "./commands/setup-tickets.js";
import { setupAutoRoleCommand } from "./commands/setup-autorole.js";
import { permissionsCommand } from "./commands/permissions.js";
import { welcomeCommand } from "./commands/welcome.js";
import { welcomeSystemCommand, handleWelcomeSystemInteraction } from "./commands/welcome-system.js";
import { ticketPanelEditCommand } from "./commands/ticket-panel-edit.js";
import { handlePermissionsInteraction } from "./permissions/permissions.js";
import { handleAutoRoleInteraction } from "./autorole/autorole-interactions.js";
import { giveAutoRole } from "./autorole/autorole.js";
import { handleTicketButton, handleTicketSelectMenu, TICKET_REMOVE_MEMBER_MENU } from "./tickets/ticketInteractions.js";
import { registerTicketPanelFlow } from "./tickets/ticket-panel-flow.js";
import { registerWarningSystem } from "./warnings/index.js";
import { registerTimeoutSystem } from "./timeouts/index.js";
import { registerRemovalSystem } from "./removals/index.js";
import { registerNicknameSystem } from "./nickname/nickname.js";
import { registerBanSystem } from "./bans/index.js";
import { registerSaySystem } from "./say/say.js";
import { registerAntiSpam } from "./automod/anti-spam.js";
import { registerBadWords } from "./automod/bad-words.js";
import { registerLockSystem } from "./lock/lock.js";
import { registerClearSystem } from "./clear/index.js";
import { registerRoleSystem } from "./roles/roles.js";
import { registerAntiLink } from "./automod/anti-link.js";
import { registerAntiMassMention } from "./automod/anti-mass-mention.js";
import { registerAutoCleanupSystem } from "./cleanup/index.js";
import { registerUndoSystem } from "./moderation/undo.js";
import { sendMemberJoinLog, sendMemberLeaveLog, sendMessageDeleteLog, sendMessageEditLog, sendVoiceJoinLog, sendVoiceLeaveLog, sendVoiceMoveLog, sendChannelLog, sendRoleLog } from "./logs/index.js";
import { sendWelcomeMessage } from "./welcome.js";
import { registerAntiNuke } from "./security/anti-nuke.js";
import { registerAntiRaid } from "./security/anti-raid.js";
import { antiRaidCommand, handleAntiRaidCommand } from "./commands/anti-raid.js";
import { badWordsCommand, handleBadWordsCommand } from "./commands/bad-words.js";
import { quietChatCommand, handleQuietChatCommand } from "./commands/quiet-chat.js";
import { registerQuietChat } from "./community/quiet-chat.js";
import { handleSimpleGreeting } from "./community/greetings.js";

const token = process.env.DISCORD_TOKEN?.trim();
const clientId = process.env.DISCORD_CLIENT_ID?.trim();
const guildId = process.env.DISCORD_GUILD_ID?.trim();
if (!token) throw new Error("DISCORD_TOKEN is missing. Add it to your hosting environment.");

const roleConfigStore = new RoleConfigStore();
const tournamentStore = new TournamentStore();
const conversationRequestGuard = new ConversationRequestGuard();
const conversationContextStore = new ConversationContextStore(20, process.env.DATABASE_PATH?.trim() || "/data/storage/bot.sqlite");
const aiProvider = createCloudflareAIProvider();

const legacyCommands = [setupCommand, setupLogSystemCommand, setupTicketsCommand, setupAutoRoleCommand, permissionsCommand, embedCommand, welcomeCommand, welcomeSystemCommand, ticketPanelEditCommand];

const client = new Client({ intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildMessages, GatewayIntentBits.DirectMessages, GatewayIntentBits.MessageContent, GatewayIntentBits.GuildMembers, GatewayIntentBits.GuildVoiceStates, GatewayIntentBits.GuildModeration], partials: [Partials.Channel] });
// The bot registers separate message handlers for its independent feature modules.
// Keep a finite listener limit above the current intentional count to avoid a false-positive warning.
client.setMaxListeners(20);
startDashboardApi(client);
installEmbedPolicy(client);
registerTicketPanelFlow(client);
registerWarningSystem(client);
registerTimeoutSystem(client);
registerRemovalSystem(client);
registerNicknameSystem(client);
registerBanSystem(client);
registerSaySystem(client);
registerAntiSpam(client);
registerBadWords(client);
registerLockSystem(client);
registerClearSystem(client);
registerRoleSystem(client);
registerAntiLink(client);
registerAntiMassMention(client);
registerAutoCleanupSystem(client);
registerUndoSystem(client);
registerAntiNuke(client);
registerAntiRaid(client);
registerQuietChat(client);

client.on(Events.GuildMemberAdd, async (member) => {
  try {
    await giveAutoRole(member);
    await sendWelcomeMessage(member.guild, member);
    await sendMemberJoinLog(member.guild, member.user.username, member.toString(), member.id, member.user.createdAt, member.guild.memberCount);
  } catch (error) { console.error("Member join handling failed:", error); }
});
client.on(Events.GuildMemberRemove, async (member) => {
  try { await sendMemberLeaveLog(member.guild, member.user.username, member.id, member.guild.memberCount); }
  catch (error) { console.error("Member leave log failed:", error); }
});
client.on(Events.MessageDelete, async (message) => {
  try { if (message.guild && !message.author?.bot) await sendMessageDeleteLog(message.guild, message); }
  catch (error) { console.error("Message delete log failed:", error); }
});
client.on(Events.MessageUpdate, async (oldMessage, newMessage) => {
  try { if (!newMessage.guild || newMessage.author?.bot || oldMessage.content === newMessage.content) return; await sendMessageEditLog(newMessage.guild, oldMessage, newMessage); }
  catch (error) { console.error("Message edit log failed:", error); }
});
client.on(Events.VoiceStateUpdate, async (oldState, newState) => {
  try {
    const member = newState.member ?? oldState.member;
    if (!member || member.user.bot) return;
    if (!oldState.channelId && newState.channelId) await sendVoiceJoinLog(newState.guild, member.toString(), member.id, newState.channel?.name ?? "Unknown");
    else if (oldState.channelId && !newState.channelId) await sendVoiceLeaveLog(newState.guild, member.toString(), member.id, oldState.channel?.name ?? "Unknown");
    else if (oldState.channelId && newState.channelId && oldState.channelId !== newState.channelId) await sendVoiceMoveLog(newState.guild, member.toString(), member.id, oldState.channel?.name ?? "Unknown", newState.channel?.name ?? "Unknown");
  } catch (error) { console.error("Voice log failed:", error); }
});
client.on(Events.ChannelCreate, async (channel) => {
  try { if (channel.guild) await sendChannelLog(channel.guild, "تم إنشاء قناة", "<#" + channel.id + ">", undefined, channel.name); }
  catch (error) { console.error("Channel create log failed:", error); }
});
client.on(Events.ChannelDelete, async (channel) => {
  try { if (channel.guild) await sendChannelLog(channel.guild, "تم حذف قناة", "#" + channel.name, channel.name); }
  catch (error) { console.error("Channel delete log failed:", error); }
});
client.on(Events.ChannelUpdate, async (oldChannel, newChannel) => {
  try {
    if (!newChannel.guild) return;
    if (oldChannel.name !== newChannel.name) await sendChannelLog(newChannel.guild, "تم تغيير اسم قناة", "<#" + newChannel.id + ">", oldChannel.name ?? "بدون اسم", newChannel.name);
    if (oldChannel.parentId !== newChannel.parentId) await sendChannelLog(newChannel.guild, "تم تغيير تصنيف قناة", "<#" + newChannel.id + ">", oldChannel.parent?.name ?? "بدون تصنيف", newChannel.parent?.name ?? "بدون تصنيف");
  } catch (error) { console.error("Channel update log failed:", error); }
});
client.on(Events.GuildRoleCreate, async (role) => {
  try { await sendRoleLog(role.guild, "تم إنشاء رول", role.toString(), undefined, undefined, undefined, role.name); }
  catch (error) { console.error("Role create log failed:", error); }
});
client.on(Events.GuildRoleDelete, async (role) => {
  try { await sendRoleLog(role.guild, "تم حذف رول", "@" + role.name, undefined, undefined, role.name); }
  catch (error) { console.error("Role delete log failed:", error); }
});
client.on(Events.GuildRoleUpdate, async (oldRole, newRole) => {
  try {
    if (oldRole.name !== newRole.name) await sendRoleLog(newRole.guild, "تم تغيير اسم رول", newRole.toString(), undefined, undefined, oldRole.name, newRole.name);
    if (oldRole.color !== newRole.color) await sendRoleLog(newRole.guild, "تم تغيير لون رول", newRole.toString(), undefined, undefined, oldRole.hexColor, newRole.hexColor);
    if (oldRole.hoist !== newRole.hoist) await sendRoleLog(newRole.guild, "تم تغيير ظهور الرول", newRole.toString(), undefined, undefined, oldRole.hoist ? "مفعّل" : "غير مفعّل", newRole.hoist ? "مفعّل" : "غير مفعّل");
    if (oldRole.mentionable !== newRole.mentionable) await sendRoleLog(newRole.guild, "تم تغيير Mention للرول", newRole.toString(), undefined, undefined, oldRole.mentionable ? "مفعّل" : "غير مفعّل", newRole.mentionable ? "مفعّل" : "غير مفعّل");
  } catch (error) { console.error("Role update log failed:", error); }
});
client.once(Events.ClientReady, (readyClient) => {
  console.info(`Logged in as ${readyClient.user.tag}`);
  console.info(aiProvider ? "Cloudflare AI provider configured." : "AI disabled: Cloudflare AI credentials are not configured.");
});

client.on(Events.InteractionCreate, async (interaction) => {
  try {
    if (await handleWelcomeSystemInteraction(interaction)) return;
    if (interaction.isButton() || interaction.isStringSelectMenu() || interaction.isModalSubmit()) {
      if (await handleEmbedInteraction(interaction)) return;
    }
    if ((interaction.isRoleSelectMenu() || interaction.isStringSelectMenu() || interaction.isButton()) &&
        (interaction.customId.startsWith("permissions_") || interaction.customId.startsWith("permissions:"))) {
      await handlePermissionsInteraction(interaction);
      return;
    }
    if (interaction.isButton() && ["ticket_select_type","ticket_claim","ticket_add_member","ticket_close","ticket_close_confirm","ticket_close_cancel"].includes(interaction.customId)) {
      await handleTicketButton(interaction);
      return;
    }
    if (interaction.isStringSelectMenu() && interaction.customId === "ticket_type_menu") {
      await handleTicketSelectMenu(interaction);
      return;
    }
    if (interaction.isUserSelectMenu() && ["ticket_add_member_menu", TICKET_REMOVE_MEMBER_MENU].includes(interaction.customId)) {
      await handleTicketSelectMenu(interaction);
      return;
    }
    if (interaction.isRoleSelectMenu() && interaction.customId === "autorole_select") {
      await handleAutoRoleInteraction(interaction);
      return;
    }
    if (await handleTournamentInteraction(interaction, tournamentStore, client)) return;
    if (interaction.isButton() && await handleTournamentDeleteInteraction(interaction)) return;
    if (interaction.isButton() && await handleTournamentArchiveInteraction(interaction)) return;
    if (interaction.isButton() && await handleServerPlanInteraction(interaction, roleConfigStore)) return;
    if (interaction.isChatInputCommand() && await handlePingInteraction(interaction)) return;
    if (interaction.isChatInputCommand() && await handleModerationInteraction(interaction)) return;
    if (interaction.isChatInputCommand() && await handleAntiRaidCommand(interaction)) return;
    if (interaction.isChatInputCommand() && await handleBadWordsCommand(interaction)) return;
    if (interaction.isChatInputCommand() && await handleQuietChatCommand(interaction)) return;
    if (interaction.isChatInputCommand()) {
      const legacyCommand = legacyCommands.find((command) => command.data.name === interaction.commandName);
      if (legacyCommand) {
        await legacyCommand.execute(interaction);
        return;
      }
    }
    await handleRoleSetupInteraction(interaction, roleConfigStore);
  } catch (error) {
    console.error("Failed to process interaction:", error);
    if (interaction.isRepliable() && !interaction.replied && !interaction.deferred) {
      await interaction.reply({ content: "حصل خطأ أثناء تنفيذ الأمر. حاول مرة تانية.", flags: MessageFlags.Ephemeral }).catch((replyError: unknown) => console.error("Failed to send interaction error response:", replyError));
    }
  }
});

client.on(Events.MessageCreate, async (message) => {
  const botUser = client.user;
  if (!botUser) return;
  try {
    if (await handleTournamentDMMessage(message, tournamentStore)) return;
    if (await handleTournamentTextRequest(message, tournamentStore, client)) return;
    if (isTournamentDeleteRequest(message.content)) {
      await createTournamentDeletePreview(message, tournamentStore);
      return;
    }
    if (isTournamentArchiveRequest(message.content)) {
      await createTournamentArchivePreview(message, tournamentStore);
      return;
    }
    const request = await getConversationRequest(message, botUser.id);
    if (!request) {
      await handleSimpleGreeting(message);
      return;
    }
    const guardResult = conversationRequestGuard.check(message.author.id, request.prompt);
    if (!guardResult.allowed) {
      if (guardResult.reason === "too_long") await message.reply({ content: "الرسالة طويلة جدًا. اختصرها وحاول تاني.", allowedMentions: { repliedUser: false } });
      return;
    }
    if (!aiProvider) {
      await message.reply({ content: "الـAI لسه مش متوصل. إعدادات الخدمة مش مكتملة.", allowedMentions: { repliedUser: false } });
      return;
    }
    if (await handleImageRequest(request, {
      accountId: process.env.CLOUDFLARE_ACCOUNT_ID?.trim() ?? "",
      apiToken: process.env.CLOUDFLARE_API_TOKEN?.trim() ?? "",
      editingEnabled: process.env.CLOUDFLARE_IMAGE_EDITING_ENABLED?.trim().toLowerCase() === "true",
    })) return;
    if (isServerRulesRequest(request.prompt)) {
      if (!message.member || resolveAdminTier(message.member, roleConfigStore) !== "upper") {
        await message.reply({ content: "نشر قوانين السيرفر الرسمية متاح للإدارة العليا فقط.", allowedMentions: { repliedUser: false } });
        return;
      }
      const botMember = message.guild?.members.me;
      if (!botMember?.permissionsIn(message.channel).has(PermissionFlagsBits.SendMessages) ||
          !botMember?.permissionsIn(message.channel).has(PermissionFlagsBits.EmbedLinks)) {
        await message.reply({ content: "البوت محتاج صلاحية Send Messages وEmbed Links في القناة دي.", allowedMentions: { repliedUser: false } });
        return;
      }
      await publishServerRules(message);
      return;
    }
    if (isServerManagementRequest(request.prompt)) {
      if (!message.member || resolveAdminTier(message.member, roleConfigStore) !== "upper" ||
          !message.member.permissions.has(PermissionFlagsBits.ManageRoles) ||
          !message.member.permissions.has(PermissionFlagsBits.ManageChannels)) {
        await message.reply({ content: "تجهيز السيرفر وإنشاء الرولات والقنوات متاح للإدارة العليا فقط، مع صلاحيات Manage Roles وManage Channels في Discord.", allowedMentions: { repliedUser: false } });
        return;
      }
      await createServerPlanPreview(message, aiProvider, request.prompt);
      return;
    }
    if (isPotentialAIActionRequest(request.prompt) &&
        await handleAIActionRequest(message, aiProvider, request.prompt, roleConfigStore)) return;
    await handleConversationRequest(request, { provider: aiProvider, contextStore: conversationContextStore });
  } catch (error) {
    console.error("Failed to process incoming message:", error);
    await message.reply({ content: "حصل خطأ وأنا بحاول أجهز الرد. جرّب تاني بعد شوية.", allowedMentions: { repliedUser: false } }).catch((replyError: unknown) => console.error("Failed to send AI error notice:", replyError));
  }
});

client.on(Events.Error, (error) => console.error("Discord client error:", error));
let isShuttingDown = false;
const shutdown = (signal: string): void => {
  if (isShuttingDown) return;
  isShuttingDown = true;
  console.info(`Received ${signal}; shutting down cleanly.`);
  client.destroy();
  roleConfigStore.close();
  tournamentStore.close();
  conversationContextStore.close();
};
process.once("SIGINT", () => shutdown("SIGINT"));
process.once("SIGTERM", () => shutdown("SIGTERM"));

if (clientId) {
  const rest = new REST({ version: "10" }).setToken(token);
  const commandBody = [...roleSetupCommands, pingCommand, antiRaidCommand, badWordsCommand, quietChatCommand, ...tournamentCommands, ...moderationCommands, ...legacyCommands.map((command) => command.data)].map((command) => command.toJSON());
  try {
    if (guildId) {
      await rest.put(Routes.applicationGuildCommands(clientId, guildId), { body: commandBody });
      console.info(`Registered ${commandBody.length} guild slash commands for ${guildId}.`);
    } else {
      await rest.put(Routes.applicationCommands(clientId), { body: commandBody });
      console.info(`Registered ${commandBody.length} global slash commands.`);
    }
  } catch (error) {
    console.error("Failed to register slash commands automatically:", error);
  }
} else {
  console.warn("DISCORD_CLIENT_ID is missing; slash commands were not registered.");
}
try {
  await client.login(token);
} catch (error) {
  console.error("Failed to log in to Discord:", error);
  roleConfigStore.close();
  tournamentStore.close();
  process.exitCode = 1;
}
