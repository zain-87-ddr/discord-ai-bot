import { setupCommand } from "./setup.js";
import { setupLogSystemCommand } from "./setup-log-system.js";
import { setupTicketsCommand } from "./setup-tickets.js";
import { setupAutoRoleCommand } from "./setup-autorole.js";
import { permissionsCommand } from "./permissions.js";
import { embedCommand } from "./embed.js";
import { welcomeCommand } from "./welcome.js";
import { ticketPanelEditCommand } from "./ticket-panel-edit.js";

/** Legacy command modules, kept in one place for integrations that need the list. */
export const commands = [
  setupCommand,
  setupLogSystemCommand,
  setupTicketsCommand,
  setupAutoRoleCommand,
  permissionsCommand,
  embedCommand,
  welcomeCommand,
  ticketPanelEditCommand,
];
