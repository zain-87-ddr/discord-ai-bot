import "dotenv/config";
import { Client, Events, GatewayIntentBits, MessageFlags, Partials, PermissionFlagsBits, REST, Routes } from "discord.js";
import { handleRoleSetupInteraction, roleSetupCommands } from "./commands/role-setup.js";
import { handlePingInteraction, pingCommand } from "./commands/ping.js";
import { handleModerationInteraction, moderationCommands } from "./commands/moderation.js";
import { handleTournamentInteraction, handleTournamentDMMessage, handleTournamentTextRequest, tournamentCommands } from "./commands/tournament.js";
import { TournamentStore } from "./storage/tournament-store.js";
import { getConversationRequest } from "./discord/message-intake.js";
import { ConversationRequestGuard } from "./discord/conversation-request-guard.js";
import { handleConversationRequest } from "./ai/conversation-service.js";
import { ConversationContextStore } from "./ai/conversation-context.js";
import { createCloudflareAIProvider } from "./ai/cloudflare-provider.js";
import { RoleConfigStore } from "./storage/role-config-store.js";
import { createServerPlanPreview, handleServerPlanInteraction, isServerManagementRequest } from "./discord/server-manager.js";
import { createTournamentArchivePreview, handleTournamentArchiveInteraction, isTournamentArchiveRequest } from "./discord/tournament-archive.js";
import { createTournamentDeletePreview, handleTournamentDeleteInteraction, isTournamentDeleteRequest } from "./discord/tournament-delete.js";

const token = process.env.DISCORD_TOKEN?.trim();
const clientId = process.env.DISCORD_CLIENT_ID?.trim();
const guildId = process.env.DISCORD_GUILD_ID?.trim();
if (!token) throw new Error("DISCORD_TOKEN is missing. Add it to your hosting environment.");

const roleConfigStore = new RoleConfigStore();
const tournamentStore = new TournamentStore();
const conversationRequestGuard = new ConversationRequestGuard();
const conversationContextStore = new ConversationContextStore();
const aiProvider = createCloudflareAIProvider();

const client = new Client({ intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildMessages, GatewayIntentBits.DirectMessages, GatewayIntentBits.MessageContent], partials: [Partials.Channel] });
client.once(Events.ClientReady, (readyClient) => {
  console.info(`Logged in as ${readyClient.user.tag}`);
  console.info(aiProvider ? "Cloudflare AI provider configured." : "AI disabled: Cloudflare AI credentials are not configured.");
});

client.on(Events.InteractionCreate, async (interaction) => {
  try {
    if (await handleTournamentInteraction(interaction, tournamentStore, client)) return;
    if (interaction.isButton() && await handleTournamentDeleteInteraction(interaction)) return;
    if (interaction.isButton() && await handleTournamentArchiveInteraction(interaction)) return;
    if (interaction.isButton() && await handleServerPlanInteraction(interaction)) return;
    if (interaction.isChatInputCommand() && await handlePingInteraction(interaction)) return;
    if (interaction.isChatInputCommand() && await handleModerationInteraction(interaction)) return;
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
    if (!request) return;
    const guardResult = conversationRequestGuard.check(message.author.id, request.prompt);
    if (!guardResult.allowed) {
      if (guardResult.reason === "too_long") await message.reply({ content: "الرسالة طويلة جدًا. اختصرها وحاول تاني.", allowedMentions: { repliedUser: false } });
      return;
    }
    if (!aiProvider) {
      await message.reply({ content: "الـAI لسه مش متوصل. إعدادات الخدمة مش مكتملة.", allowedMentions: { repliedUser: false } });
      return;
    }
    if (isServerManagementRequest(request.prompt)) {
      if (!message.member?.permissions.has(PermissionFlagsBits.Administrator)) {
        await message.reply({ content: "إنشاء القنوات والرولات وتعديل تنظيم السيرفر متاح لمديري السيرفر فقط.", allowedMentions: { repliedUser: false } });
        return;
      }
      await createServerPlanPreview(message, aiProvider, request.prompt);
      return;
    }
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
};
process.once("SIGINT", () => shutdown("SIGINT"));
process.once("SIGTERM", () => shutdown("SIGTERM"));

if (clientId) {
  const rest = new REST({ version: "10" }).setToken(token);
  const commandBody = [...roleSetupCommands, pingCommand, ...tournamentCommands, ...moderationCommands].map((command) => command.toJSON());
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
