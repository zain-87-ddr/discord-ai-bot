import "dotenv/config";
import { Client, Events, GatewayIntentBits } from "discord.js";

const token = process.env.DISCORD_TOKEN?.trim();

if (!token) {
  throw new Error(
    "DISCORD_TOKEN is missing. Add it to your local .env file or hosting environment.",
  );
}

const client = new Client({
  intents: [GatewayIntentBits.Guilds],
});

client.once(Events.ClientReady, (readyClient) => {
  console.info(`Logged in as ${readyClient.user.tag}`);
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
