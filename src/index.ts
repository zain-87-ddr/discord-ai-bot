import "dotenv/config";
import { Client, Events, GatewayIntentBits, MessageFlags } from "discord.js";
import { handleRoleSetupInteraction } from "./commands/role-setup.js";
import { getConversationRequest } from "./discord/message-intake.js";
import { RoleConfigStore } from "./storage/role-config-store.js";

const token = process.env.DISCORD_TOKEN?.trim();

if (!token) {
  throw new Error(
    "DISCORD_TOKEN is missing. Add it to your local .env file or hosting environment.",
  );
}

const roleConfigStore = new RoleConfigStore();

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent,
  ],
});

client.once(Events.ClientReady, (readyClient) => {
  console.info(`Logged in as ${readyClient.user.tag}`);
});

client.on(Events.InteractionCreate, async (interaction) => {
  try {
    await handleRoleSetupInteraction(interaction, roleConfigStore);
  } catch (error) {
    console.error("Failed to process interaction:", error);

    if (interaction.isRepliable() && !interaction.replied && !interaction.deferred) {
      await interaction.reply({
        content: "حصل خطأ أثناء تنفيذ الأمر. حاول مرة تانية.",
        flags: MessageFlags.Ephemeral,
      }).catch((replyError: unknown) => {
        console.error("Failed to send interaction error response:", replyError);
      });
    }
  }
});

client.on(Events.MessageCreate, async (message) => {
  const botUser = client.user;

  if (!botUser) {
    return;
  }

  try {
    const request = await getConversationRequest(message, botUser.id);

    if (!request) {
      return;
    }

    // AI replies remain disabled until a provider is selected and approved.
    console.info("AI conversation request received:", {
      guildId: message.guildId,
      channelId: message.channelId,
      userId: message.author.id,
      destination: request.destination,
      isReply: request.repliedToBotMessage !== null,
    });
  } catch (error) {
    console.error("Failed to process incoming message:", error);
  }
});

client.on(Events.Error, (error) => {
  console.error("Discord client error:", error);
});

let isShuttingDown = false;
const shutdown = (signal: string): void => {
  if (isShuttingDown) return;
  isShuttingDown = true;
  console.info(`Received ${signal}; shutting down cleanly.`);
  client.destroy();
  roleConfigStore.close();
};

process.once("SIGINT", () => shutdown("SIGINT"));
process.once("SIGTERM", () => shutdown("SIGTERM"));

try {
  await client.login(token);
} catch (error) {
  console.error("Failed to log in to Discord:", error);
  roleConfigStore.close();
  process.exitCode = 1;
}
