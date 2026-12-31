import "dotenv/config";
import { REST, Routes } from "discord.js";
import { roleSetupCommands } from "./commands/role-setup.js";
import { pingCommand } from "./commands/ping.js";
import { tournamentCommands } from "./commands/tournament.js";
import { moderationCommands } from "./commands/moderation.js";
import { antiRaidCommand } from "./commands/anti-raid.js";
import { badWordsCommand } from "./commands/bad-words.js";
import { quietChatCommand } from "./commands/quiet-chat.js";
import { setupCommand } from "./commands/setup.js";
import { setupLogSystemCommand } from "./commands/setup-log-system.js";
import { setupTicketsCommand } from "./commands/setup-tickets.js";
import { setupAutoRoleCommand } from "./commands/setup-autorole.js";
import { permissionsCommand } from "./commands/permissions.js";
import { embedCommand } from "./commands/embed.js";
import { welcomeCommand } from "./commands/welcome.js";
import { welcomeSystemCommand } from "./commands/welcome-system.js";
import { ticketPanelEditCommand } from "./commands/ticket-panel-edit.js";

const token = process.env.DISCORD_TOKEN?.trim();
const clientId = process.env.DISCORD_CLIENT_ID?.trim();
const guildId = process.env.DISCORD_GUILD_ID?.trim();

if (!token || !clientId) {
  throw new Error("DISCORD_TOKEN and DISCORD_CLIENT_ID are required to deploy slash commands.");
}

const rest = new REST({ version: "10" }).setToken(token);
const legacyCommands = [setupCommand, setupLogSystemCommand, setupTicketsCommand, setupAutoRoleCommand, permissionsCommand, embedCommand, welcomeCommand, welcomeSystemCommand, ticketPanelEditCommand];
const body = [...roleSetupCommands, pingCommand, antiRaidCommand, badWordsCommand, quietChatCommand, ...tournamentCommands, ...moderationCommands, ...legacyCommands.map((command) => command.data)].map((command) => command.toJSON());

if (guildId) {
  await rest.put(Routes.applicationGuildCommands(clientId, guildId), { body });
  console.info(`Deployed ${body.length} guild commands to ${guildId}.`);
} else {
  await rest.put(Routes.applicationCommands(clientId), { body });
  console.info(`Deployed ${body.length} global commands. Global command updates may take time to appear.`);
}
