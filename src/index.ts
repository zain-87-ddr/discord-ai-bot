import "dotenv/config";
import { Client, Events, GatewayIntentBits } from "discord.js";
import { getConversationRequest } from "./discord/message-intake.js";

const token = process.env.DISCORD_TOKEN?.trim();

if (!token) {
  throw new Error(
    "DISCORD_TOKEN is missing. Add it to your local .env file or hosting environment.",
  );
}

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

    // The AI provider and response delivery are added in the next implementation step.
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

try {
  await client.login(token);
} catch (error) {
  console.error("Failed to log in to Discord:", error);
  process.exitCode = 1;
}
