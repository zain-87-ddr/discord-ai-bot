// @ts-nocheck
import {
  mkdirSync,
  readFileSync,
  writeFileSync,
} from "node:fs";

import {
  dirname,
  resolve,
} from "node:path";

export type EmbedTemplate =
  | "system"
  | "setup"
  | "warning"
  | "max-warning"
  | "timeout"
  | "untimeout"
  | "ban"
  | "unban"
  | "clear"
  | "role-add"
  | "role-remove"
  | "lock"
  | "unlock"
  | "nickname"
  | "welcome"
  | "automod"
  | "log-ban"
  | "log-timeout"
  | "log-warn"
  | "log-clear"
  | "log-automod"
  | "log-member"
  | "log-message"
  | "log-voice"
  | "log-ticket"
  | "log-channel"
  | "log-nickname"
  | "log-role"
  | "ticket-panel"
  | "ticket-open"
  | "ticket-services";

export type EmbedSeparatorPosition =
  | "top"
  | "after-author"
  | "after-title"
  | "after-description"
  | "after-fields"
  | "between-fields"
  | "before-footer"
  | "bottom";

export const DEFAULT_EMBED_SEPARATORS: EmbedSeparatorPosition[] = [];

export type EmbedFieldStyle = {
  name: string;
  value: string;
  inline: boolean;
};

export type EmbedStyle = {
  title?: string;
  description?: string;
  author?: {
    name: string;
    url?: string;
    iconURL?: string;
  };
  footer?: {
    text: string;
    iconURL?: string;
  };
  image?: string;
  thumbnail?: string;
  color?: number;
  fields?: EmbedFieldStyle[];
  separators?: EmbedSeparatorPosition[];
  timestamp?: boolean;
};

export type EmbedVariables = Record<
  string,
  string | number | null | undefined
>;

export type PublishedEmbedReference = {
  guildId: string;
  channelId: string;
  messageId: string;
  template: EmbedTemplate;
  style: EmbedStyle;
  variables?: EmbedVariables;
};

type GuildStyles = Partial<Record<EmbedTemplate, EmbedStyle>>;
type Store = Record<string, GuildStyles>;

const DATABASE_PATH = process.env.DATABASE_PATH?.trim() || "/data/storage/bot.sqlite";
const FILE_PATH = resolve(dirname(DATABASE_PATH), "embed-settings.json");
const PREVIOUS_FILE_PATH = resolve(process.env.BOT_DATA_DIR?.trim() || "/data/storage", "embed-settings.json");
const LEGACY_FILE_PATH = resolve(process.cwd(), "data", "embed-settings.json");

function readStore(): Store {
  try {
    let raw: string;
    try { raw = readFileSync(FILE_PATH, "utf8"); }
    catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
      try {
        raw = readFileSync(PREVIOUS_FILE_PATH, "utf8");
      } catch (previousError) {
        if ((previousError as NodeJS.ErrnoException).code !== "ENOENT") throw previousError;
        raw = readFileSync(LEGACY_FILE_PATH, "utf8");
      }
    }
    const parsed: unknown = JSON.parse(raw);

    if (
      !parsed ||
      typeof parsed !== "object" ||
      Array.isArray(parsed)
    ) {
      return {};
    }

    return parsed as Store;
  } catch {
    return {};
  }
}

function writeStore(store: Store): void {
  mkdirSync(dirname(FILE_PATH), {
    recursive: true,
  });

  writeFileSync(
    FILE_PATH,
    JSON.stringify(store, null, 2),
    "utf8",
  );
}

export function getEmbedStyle(
  guildId: string,
  template: EmbedTemplate,
): EmbedStyle | undefined {
  return readStore()[guildId]?.[template];
}

export function saveEmbedStyle(
  guildId: string,
  template: EmbedTemplate,
  style: EmbedStyle,
): void {
  const store = readStore();

  store[guildId] ??= {};
  store[guildId][template] = structuredClone(style);

  writeStore(store);
}

export function replaceEmbedVariables(
  value: string,
  variables: EmbedVariables = {},
): string {
  return value.replace(
    /\{([a-zA-Z0-9_]+)\}/g,
    (match, key: string) => {
      const replacement = variables[key];

      return replacement === undefined ||
        replacement === null
        ? match
        : String(replacement);
    },
  );
}

/**
 * Extract common template variables from an existing embed.
 * This allows log templates to use their actual field values
 * without every log function having to pass the same variables again.
 */
function inferEmbedVariables(
  embed: import("discord.js").EmbedBuilder,
): EmbedVariables {
  const variables: EmbedVariables = {};

  const fields = embed.data.fields ?? [];

  for (const field of fields) {
    const label = field.name
      .replace(/[^\p{L}\p{N}]/gu, "")
      .toLowerCase();

    const value = field.value;

    if (
      label.includes("member") ||
      label.includes("العضو")
    ) {
      variables.member ??= value;
    }

    if (
      label.includes("moderator") ||
      label.includes("بواسطة")
    ) {
      variables.moderator ??= value;
    }

    if (
      label.includes("reason") ||
      label.includes("السبب")
    ) {
      variables.reason ??= value;
    }

    if (
      label.includes("duration") ||
      label.includes("المدة")
    ) {
      variables.duration ??= value;
    }

    if (
      label.includes("warning") ||
      label.includes("التحذيرات")
    ) {
      variables.count ??= value;
    }

    if (
      label.includes("membercount") ||
      label.includes("عددالأعضاء")
    ) {
      variables.member_count ??= value;
      variables.count ??= value;
    }

    if (
      label.includes("deletedmessages") ||
      label.includes("عددالرسائل")
    ) {
      variables.amount ??= value;
    }

    if (
      label.includes("channel") ||
      label.includes("القناة")
    ) {
      variables.channel ??= value;
    }

    if (
      label.includes("ticket") ||
      label.includes("التذكرة")
    ) {
      variables.ticket ??= value;
    }

    if (
      label.includes("role") ||
      label.includes("الرتبة")
    ) {
      variables.role ??= value;
    }

    if (
      label.includes("action") ||
      label.includes("الإجراء")
    ) {
      variables.action ??= value;
    }

    if (
      label.includes("details") ||
      label.includes("التفاصيل")
    ) {
      variables.details ??= value;
      variables.content ??= value;
    }

    if (
      label.includes("messagecontent") ||
      label.includes("محتوىالرسالة")
    ) {
      variables.content ??= value;
    }

    if (
      label.includes("before") ||
      label.includes("قبلالتعديل")
    ) {
      variables.old_content ??= value;
      variables.old_value ??= value;
      variables.old_name ??= value;
    }

    if (
      label.includes("after") ||
      label.includes("بعدالتعديل")
    ) {
      variables.new_content ??= value;
      variables.new_value ??= value;
      variables.new_name ??= value;
    }

    if (
      label.includes("voicechannel") ||
      label.includes("القناةالصوتية")
    ) {
      variables.channel ??= value;
    }

    if (
      label.includes("from") ||
      label.includes("من")
    ) {
      variables.old_channel ??= value;
    }

    if (
      label.includes("to") ||
      label.includes("إلى")
    ) {
      variables.new_channel ??= value;
    }
  }

  const title = embed.data.title;

  if (title) {
    variables.title ??= title;
    variables.action ??= title;
  }

  return variables;
}

export function applyEmbedStyle(
  guildId: string,
  template: EmbedTemplate,
  embed: import("discord.js").EmbedBuilder,
  variables: EmbedVariables = {},
): import("discord.js").EmbedBuilder {
  const configuredStyle = getEmbedStyle(guildId, template) ?? {};
  const baseData = embed.toJSON();
  const resolvedVariables: EmbedVariables = {
    ...inferEmbedVariables(embed),
    ...variables,
  };

  const preserveVariables = (value: string): string => {
    const entries = Object.entries(resolvedVariables)
      .filter(([key, value]) =>
        key !== "title" && key !== "action" &&
        value !== undefined && value !== null && String(value).length > 0
      )
      .sort((a, b) => String(b[1]).length - String(a[1]).length);
    let result = value;
    for (const [key, rawValue] of entries) {
      result = result.split(String(rawValue)).join(`{${key}}`);
    }
    return result;
  };

  const baseStyle: EmbedStyle = {
    ...(baseData.title ? { title: preserveVariables(baseData.title) } : {}),
    ...(baseData.description ? { description: preserveVariables(baseData.description) } : {}),
    ...(baseData.author ? { author: { name: preserveVariables(baseData.author.name), ...(baseData.author.url ? { url: baseData.author.url } : {}), ...(baseData.author.icon_url ? { iconURL: baseData.author.icon_url } : {}) } } : {}),
    ...(baseData.footer ? { footer: { text: preserveVariables(baseData.footer.text), ...(baseData.footer.icon_url ? { iconURL: baseData.footer.icon_url } : {}) } } : {}),
    ...(baseData.image?.url ? { image: baseData.image.url } : {}),
    ...(baseData.thumbnail?.url ? { thumbnail: baseData.thumbnail.url } : {}),
    ...(typeof baseData.color === "number" ? { color: baseData.color } : {}),
    ...(baseData.fields ? { fields: baseData.fields.map((field) => ({ name: preserveVariables(field.name), value: preserveVariables(field.value), inline: Boolean(field.inline) })) } : {}),
    ...(baseData.timestamp ? { timestamp: true } : {}),
  };

  // The editor receives the original template, not the already-resolved message.
  // This keeps placeholders such as {member} and {reason} editable.
  const snapshot: EmbedStyle = {
    ...baseStyle,
    ...structuredClone(configuredStyle),
    ...(configuredStyle.separators ? { separators: [...configuredStyle.separators] } : {}),
  };

  if (configuredStyle.title !== undefined) {
    embed.setTitle(replaceEmbedVariables(configuredStyle.title, resolvedVariables) || null);
  }
  if (configuredStyle.description !== undefined) {
    embed.setDescription(replaceEmbedVariables(configuredStyle.description, resolvedVariables) || null);
  }
  if (configuredStyle.author !== undefined) {
    embed.setAuthor(configuredStyle.author.name ? {
      name: replaceEmbedVariables(configuredStyle.author.name, resolvedVariables),
      ...(configuredStyle.author.url ? { url: configuredStyle.author.url } : {}),
      ...(configuredStyle.author.iconURL ? { iconURL: configuredStyle.author.iconURL } : {}),
    } : null);
  }
  if (configuredStyle.footer !== undefined) {
    embed.setFooter(configuredStyle.footer.text ? {
      text: replaceEmbedVariables(configuredStyle.footer.text, resolvedVariables),
      ...(configuredStyle.footer.iconURL ? { iconURL: configuredStyle.footer.iconURL } : {}),
    } : null);
  }
  if (configuredStyle.image !== undefined) embed.setImage(configuredStyle.image || null);
  if (configuredStyle.thumbnail !== undefined) embed.setThumbnail(configuredStyle.thumbnail || null);
  if (configuredStyle.color !== undefined) embed.setColor(configuredStyle.color);
  if (configuredStyle.fields !== undefined) {
    embed.setFields(...configuredStyle.fields.map((field) => ({
      name: replaceEmbedVariables(field.name, resolvedVariables),
      value: replaceEmbedVariables(field.value, resolvedVariables),
      inline: field.inline,
    })));
  }
  if (configuredStyle.timestamp === true) embed.setTimestamp();
  else if (configuredStyle.timestamp === false) embed.setTimestamp(null);

  (embed as any).__gambliasSeparators = snapshot.separators;
  (embed as any).__gambliasTemplate = template;
  (embed as any).__gambliasSnapshot = snapshot;
  (embed as any).__gambliasVariables = resolvedVariables;
  return embed;
}

const LEGACY_PUBLISHED_FILE_PATH = resolve(process.cwd(), "data", "embed-published.json");
const PUBLISHED_FILE_PATH = resolve(process.env.BOT_DATA_DIR || "/data/storage", "embed-published.json");

function readPublishedStore(): Record<string, PublishedEmbedReference> {
  try {
    let raw: string;
    try { raw = readFileSync(PUBLISHED_FILE_PATH, "utf8"); }
    catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
      raw = readFileSync(LEGACY_PUBLISHED_FILE_PATH, "utf8");
    }
    const parsed: unknown = JSON.parse(raw);
    return parsed && typeof parsed === "object" && !Array.isArray(parsed)
      ? parsed as Record<string, PublishedEmbedReference>
      : {};
  } catch {
    return {};
  }
}

export function getPublishedEmbed(messageId: string): PublishedEmbedReference | undefined {
  return readPublishedStore()[messageId];
}

export function savePublishedEmbed(reference: PublishedEmbedReference): void {
  const store = readPublishedStore();
  store[reference.messageId] = structuredClone(reference);
  mkdirSync(dirname(PUBLISHED_FILE_PATH), { recursive: true });
  writeFileSync(PUBLISHED_FILE_PATH, JSON.stringify(store, null, 2), "utf8");
}
