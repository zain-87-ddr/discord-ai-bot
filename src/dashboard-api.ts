import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { timingSafeEqual } from "node:crypto";
import type { Client } from "discord.js";
import { getBadWordsConfig, setBadWordsConfig } from "./automod/bad-words-store.js";
import { getDashboardConfig, setDashboardConfig } from "./settings/dashboard-config-store.js";
import {
  getGuildSettings,
  setWelcomeSystemConfig,
  setGuildLanguage,
} from "./settings/guild-settings.js";
import { ChannelType, PermissionFlagsBits } from "discord.js";
import { configureAutoRole } from "./autorole/autorole.js";
import { getProtectionSettings, setProtectionSettings, type ProtectionSettings } from "./automod/protection-store.js";
import { getTicketGuildConfig, setTicketGuildConfig } from "./tickets/ticket-store.js";
import { sendConfiguredTicketPanel } from "./tickets/ticket-panel-flow.js";
import { getEmbedStyle, saveEmbedStyle, type EmbedTemplate, type EmbedStyle } from "./embeds/store.js";
import { getAntiRaidConfig, setAntiRaidConfig } from "./security/anti-raid-store.js";
import { getQuietChatConfig, setQuietChatConfig } from "./community/quiet-chat-store.js";

function send(response: ServerResponse, status: number, data: unknown): void {
  response.writeHead(status, { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" });
  response.end(JSON.stringify(data));
}

function authorized(request: IncomingMessage): boolean {
  const expected = process.env.BOT_API_SECRET?.trim();
  const supplied = request.headers.authorization?.replace(/^Bearer\s+/i, "").trim();
  if (!expected || !supplied) return false;
  const a = Buffer.from(expected);
  const b = Buffer.from(supplied);
  return a.length === b.length && timingSafeEqual(a, b);
}

async function readBody(request: IncomingMessage): Promise<unknown> {
  let raw = "";
  for await (const chunk of request) {
    raw += chunk.toString();
    if (raw.length > 32_000) throw new Error("Request body too large.");
  }
  return raw ? JSON.parse(raw) : {};
}

export function startDashboardApi(client: Client): void {
  const secret = process.env.BOT_API_SECRET?.trim();
  if (!secret || secret.length < 32) {
    console.warn("Dashboard API disabled: set BOT_API_SECRET to a random value of at least 32 characters.");
    return;
  }

  const server = createServer(async (request, response) => {
    const url = new URL(request.url ?? "/", "http://localhost");
    if (request.method === "GET" && url.pathname === "/health") {
      send(response, 200, { ok: true, botReady: client.isReady(), botUser: client.user?.tag ?? null });
      return;
    }
    if (!authorized(request)) {
      send(response, 401, { error: "Unauthorized." });
      return;
    }

    const match = url.pathname.match(/^\/api\/guilds\/(\d{17,20})\/(settings|bad-words|dashboard-config|resources|tickets|embeds|protection|anti-raid|quiet-chat)$/);
    if (!match) {
      send(response, 404, { error: "Not found." });
      return;
    }
    const guildId = match[1];
    const resource = match[2];
    const guild = client.guilds.cache.get(guildId);
    if (!guild) {
      send(response, 404, { error: "The bot is not a member of this server." });
      return;
    }

    try {
      if (resource === "anti-raid") {
        if (request.method === "GET") {
          send(response, 200, { config: await getAntiRaidConfig(guildId) });
          return;
        }
        if (request.method === "PUT") {
          const body = await readBody(request) as Record<string, unknown>;
          if (typeof body.enabled !== "boolean" ||
              (body.timeoutMinutes !== undefined && (typeof body.timeoutMinutes !== "number" || !Number.isInteger(body.timeoutMinutes) || body.timeoutMinutes < 1 || body.timeoutMinutes > 40320)) ||
              Object.keys(body).some(key => !["enabled", "timeoutMinutes"].includes(key))) {
            send(response, 400, { error: "Provide a valid enabled value and timeout duration (1–40320 minutes)." });
            return;
          }
          if (body.enabled === true) {
            const botMember = guild.members.me ?? await guild.members.fetchMe();
            if (!botMember.permissions.has(PermissionFlagsBits.ModerateMembers)) {
              send(response, 400, { error: "The bot needs Moderate Members permission to enable Anti-Raid." });
              return;
            }
          }
          const config = await setAntiRaidConfig(guildId, {
            enabled: body.enabled,
            ...(typeof body.timeoutMinutes === "number" ? { timeoutMinutes: body.timeoutMinutes } : {}),
          });
          send(response, 200, { ok: true, config });
          return;
        }
        send(response, 405, { error: "Method not allowed." });
        return;
      }
      if (resource === "quiet-chat") {
        if (request.method === "GET") {
          send(response, 200, { config: await getQuietChatConfig(guildId) });
          return;
        }
        if (request.method === "PUT") {
          const body = await readBody(request) as Record<string, unknown>;
          if (typeof body.enabled !== "boolean" || Object.keys(body).some(key => key !== "enabled")) {
            send(response, 400, { error: "Provide a valid enabled value." });
            return;
          }
          const config = await setQuietChatConfig(guildId, body.enabled);
          send(response, 200, { ok: true, config });
          return;
        }
        send(response, 405, { error: "Method not allowed." });
        return;
      }
      if (resource === "embeds") {
        const templates: EmbedTemplate[] = [
          "system", "setup", "warning", "max-warning", "timeout", "untimeout",
          "ban", "unban", "clear", "role-add", "role-remove", "lock", "unlock",
          "nickname", "welcome", "automod", "log-ban", "log-timeout", "log-warn",
          "log-clear", "log-automod", "log-member", "log-message", "log-voice",
          "log-ticket", "log-channel", "log-nickname", "log-role", "ticket-panel",
          "ticket-open", "ticket-services",
        ];
        if (request.method === "GET") {
          const template = url.searchParams.get("template");
          if (!template || !templates.includes(template as EmbedTemplate)) {
            send(response, 400, { error: "Choose a valid embed template." });
            return;
          }
          send(response, 200, { template, style: getEmbedStyle(guildId, template as EmbedTemplate) ?? null });
          return;
        }
        if (request.method === "PUT") {
          const body = await readBody(request) as Record<string, unknown>;
          if (typeof body.template !== "string" || !templates.includes(body.template as EmbedTemplate)) {
            send(response, 400, { error: "Choose a valid embed template." });
            return;
          }
          if (!body.style || typeof body.style !== "object" || Array.isArray(body.style)) {
            send(response, 400, { error: "Embed style must be an object." });
            return;
          }
          const style = body.style as Record<string, unknown>;
          const allowedKeys = new Set(["title", "description", "author", "footer", "image", "thumbnail", "color", "fields", "separators", "timestamp"]);
          if (Object.keys(style).some(key => !allowedKeys.has(key))) {
            send(response, 400, { error: "Embed style contains an unsupported field." });
            return;
          }
          if (
            (style.title !== undefined && (typeof style.title !== "string" || style.title.length > 256)) ||
            (style.description !== undefined && (typeof style.description !== "string" || style.description.length > 4000)) ||
            (style.color !== undefined && (typeof style.color !== "number" || !Number.isInteger(style.color) || style.color < 0 || style.color > 0xffffff)) ||
            (style.timestamp !== undefined && typeof style.timestamp !== "boolean") ||
            (style.footer !== undefined && (!style.footer || typeof style.footer !== "object" || typeof (style.footer as Record<string, unknown>).text !== "string" || ((style.footer as Record<string, unknown>).text as string).length > 2048))
          ) {
            send(response, 400, { error: "One or more embed style values are invalid." });
            return;
          }
          saveEmbedStyle(guildId, body.template as EmbedTemplate, style as EmbedStyle);
          send(response, 200, { ok: true, template: body.template, style: getEmbedStyle(guildId, body.template as EmbedTemplate) ?? null });
          return;
        }
        send(response, 405, { error: "Method not allowed." });
        return;
      }
      if (resource === "tickets") {
        const current = await getTicketGuildConfig(guildId);
        if (request.method === "GET") {
          send(response, 200, { config: current });
          return;
        }
        if (request.method === "PATCH") {
          const body = await readBody(request) as Record<string, unknown>;
          const panelChannelId = String(body.panelChannelId ?? current.panelChannelId ?? "");
          const staffRoleId = String(body.staffRoleId ?? current.staffRoleId ?? "");
          const categoryId = String(body.categoryId ?? current.categoryId ?? "");
          const logChannelId = String(body.logChannelId ?? current.logChannelId ?? "");

          const panelChannel = panelChannelId ? await guild.channels.fetch(panelChannelId).catch(() => null) : null;
          const staffRole = staffRoleId ? await guild.roles.fetch(staffRoleId).catch(() => null) : null;
          if (!panelChannel || panelChannel.type !== ChannelType.GuildText) {
            send(response, 400, { error: "Choose a valid text channel for the ticket panel." });
            return;
          }
          if (!staffRole || staffRole.id === guildId || staffRole.managed) {
            send(response, 400, { error: "Choose a valid staff role from this server." });
            return;
          }
          if (categoryId) {
            const category = await guild.channels.fetch(categoryId).catch(() => null);
            if (!category || category.type !== ChannelType.GuildCategory) {
              send(response, 400, { error: "Choose a valid ticket category." });
              return;
            }
          }
          if (logChannelId) {
            const logChannel = await guild.channels.fetch(logChannelId).catch(() => null);
            if (!logChannel || logChannel.type !== ChannelType.GuildText) {
              send(response, 400, { error: "Choose a valid text channel for ticket logs." });
              return;
            }
          }
          const config = await setTicketGuildConfig(guildId, {
            panelChannelId,
            staffRoleId,
            categoryId: categoryId || undefined,
            logChannelId: logChannelId || undefined,
          });
          send(response, 200, { ok: true, config });
          return;
        }
        if (request.method === "POST") {
          if (!current.panelChannelId || !current.staffRoleId) {
            send(response, 400, { error: "Save the ticket panel channel and staff role before publishing." });
            return;
          }
          const channel = await guild.channels.fetch(current.panelChannelId).catch(() => null);
          if (!channel || channel.type !== ChannelType.GuildText) {
            send(response, 400, { error: "The saved ticket panel channel is no longer available." });
            return;
          }
          const message = await sendConfiguredTicketPanel(channel);
          send(response, 200, { ok: true, messageId: message.id, channelId: channel.id });
          return;
        }
        send(response, 405, { error: "Method not allowed." });
        return;
      }
      if (resource === "resources") {
        if (request.method !== "GET") {
          send(response, 405, { error: "Method not allowed." });
          return;
        }
        const [channels, roles] = await Promise.all([
          guild.channels.fetch(),
          guild.roles.fetch(),
        ]);
        send(response, 200, {
          channels: channels
            .filter(channel => channel?.isTextBased() && "name" in channel)
            .map(channel => ({ id: channel!.id, name: (channel as { name: string }).name }))
            .sort((left, right) => left.name.localeCompare(right.name)),
          categories: channels
            .filter(channel => channel?.type === ChannelType.GuildCategory)
            .map(channel => ({ id: channel!.id, name: (channel as { name: string }).name }))
            .sort((left, right) => left.name.localeCompare(right.name)),
          roles: roles
            .filter(role => role.id !== guild.id && !role.managed)
            .map(role => ({ id: role.id, name: role.name, position: role.position }))
            .sort((left, right) => right.position - left.position),
        });
        return;
      }
      if (resource === "dashboard-config") {
        if (request.method === "GET") {
          send(response, 200, { config: await getDashboardConfig(guildId) });
          return;
        }
        if (request.method === "PUT") {
          const body = await readBody(request) as Record<string, unknown>;
          if (!body.config || typeof body.config !== "object" || Array.isArray(body.config)) {
            send(response, 400, { error: "config must be an object." });
            return;
          }
          const config = body.config as Record<string, unknown>;
          if (Object.keys(config).length > 100 || Object.values(config).some(value => !(typeof value === "string" || typeof value === "boolean"))) {
            send(response, 400, { error: "Invalid dashboard settings." });
            return;
          }
          const saved = await setDashboardConfig(guildId, config as Record<string, string | boolean>);
          send(response, 200, { ok: true, config: saved });
          return;
        }
        send(response, 405, { error: "Method not allowed." });
        return;
      }
      if (resource === "protection") {
        if (request.method === "GET") {
          send(response, 200, { settings: await getProtectionSettings(guildId) });
          return;
        }
        if (request.method === "PUT") {
          const body = await readBody(request) as Record<string, unknown>;
          const allowedKeys = new Set(["antiSpam", "antiLink", "antiMassMention", "antiNuke"]);
          if (
            Object.keys(body).length === 0 ||
            Object.keys(body).some(key => !allowedKeys.has(key)) ||
            Object.values(body).some(value => typeof value !== "boolean")
          ) {
            send(response, 400, { error: "Provide one or more valid protection switches." });
            return;
          }
          const settings = await setProtectionSettings(guildId, body as Partial<ProtectionSettings>);
          send(response, 200, { ok: true, settings });
          return;
        }
        send(response, 405, { error: "Method not allowed." });
        return;
      }
      if (resource === "bad-words") {
        if (request.method === "GET") {
          send(response, 200, { config: await getBadWordsConfig(guildId) });
          return;
        }
        if (request.method === "PUT") {
          const body = await readBody(request) as Record<string, unknown>;
          if (typeof body.enabled !== "boolean" || !Array.isArray(body.words) || body.words.length > 500 || !body.words.every(word => typeof word === "string" && word.trim().length > 0 && word.length <= 80)) {
            send(response, 400, { error: "Provide enabled and up to 500 non-empty words (80 characters max each)." });
            return;
          }
          const config = await setBadWordsConfig(guildId, body.enabled, body.words as string[]);
          send(response, 200, { ok: true, config });
          return;
        }
        send(response, 405, { error: "Method not allowed." });
        return;
      }
      if (request.method === "GET") {
        send(response, 200, { guild: { id: guild.id, name: guild.name }, settings: await getGuildSettings(guildId) });
        return;
      }
      if (request.method === "PATCH") {
        const body = await readBody(request) as Record<string, unknown>;
        const current = await getGuildSettings(guildId);
        if (body.language !== undefined) {
          if (body.language !== "ar" && body.language !== "en") {
            send(response, 400, { error: "language must be ar or en." }); return;
          }
          await setGuildLanguage(guildId, body.language);
        }
        if (body.autoRoleRoleId !== undefined) {
          const roleId = typeof body.autoRoleRoleId === "string" ? body.autoRoleRoleId.trim() : "";
          if (!roleId) {
            await configureAutoRole(guild, null);
          } else {
            if (!/^\d{17,20}$/.test(roleId)) {
              send(response, 400, { error: "Provide a valid role ID from this server." });
              return;
            }
            const role = await guild.roles.fetch(roleId).catch(() => null);
            const botMember = guild.members.me ?? await guild.members.fetchMe();
            if (!role || role.guild.id !== guildId || role.id === guildId || role.managed) {
              send(response, 400, { error: "The selected auto role is invalid or managed by another integration." });
              return;
            }
            if (!botMember.permissions.has(PermissionFlagsBits.ManageRoles) || role.position >= botMember.roles.highest.position) {
              send(response, 400, { error: "Move the bot's highest role above the selected auto role and grant Manage Roles." });
              return;
            }
            await configureAutoRole(guild, roleId);
          }
        }
        if (body.welcomeChannelId !== undefined || body.welcomeRulesChannelId !== undefined || body.welcomeMessageTemplate !== undefined) {
          const channelId = String(body.welcomeChannelId ?? current.welcomeChannelId ?? "");
          const rulesId = String(body.welcomeRulesChannelId ?? current.welcomeRulesChannelId ?? "");
          const template = String(body.welcomeMessageTemplate ?? current.welcomeMessageTemplate ?? "");
          if (!/^\d{17,20}$/.test(channelId) || !/^\d{17,20}$/.test(rulesId) || template.length > 1800) {
            send(response, 400, { error: "Provide valid welcome and rules channel IDs and a message under 1800 characters." }); return;
          }
          if (!guild.channels.cache.has(channelId) || !guild.channels.cache.has(rulesId)) {
            send(response, 400, { error: "One or more channels do not belong to this server." }); return;
          }
          await setWelcomeSystemConfig(guildId, channelId, rulesId, template);
        }
        send(response, 200, { ok: true, settings: await getGuildSettings(guildId) });
        return;
      }
      send(response, 405, { error: "Method not allowed." });
    } catch (error) {
      console.error("Dashboard API request failed:", error);
      send(response, 500, { error: "Internal API error." });
    }
  });

  const port = Number(process.env.PORT ?? 8080);
  server.listen(port, "0.0.0.0", () => console.info(`Dashboard API listening on port ${port}.`));
}
