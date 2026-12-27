import "dotenv/config";
import { REST, Routes } from "discord.js";
import { roleSetupCommands } from "./commands/role-setup.js";

const token = process.env.DISCORD_TOKEN?.trim();
const clientId = process.env.DISCORD_CLIENT_ID?.trim();
const guildId = process.env.DISCORD_GUILD_ID?.trim();

if (!token || !clientId) {
  throw new Error("DISCORD_TOKEN and DISCORD_CLIENT_ID are required to deploy slash commands.");
}

const rest = new REST({ version: "10" }).setToken(token);
const body = roleSetupCommands.map((command) => command.toJSON());

if (guildId) {
  await rest.put(Routes.applicationGuildCommands(clientId, guildId), { body });
  console.info(`Deployed ${body.length} guild commands to ${guildId}.`);
} else {
  await rest.put(Routes.applicationCommands(clientId), { body });
  console.info(`Deployed ${body.length} global commands. Global command updates may take time to appear.`);
}
