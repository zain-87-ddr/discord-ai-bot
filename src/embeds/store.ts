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

export const DEFAULT_EMBED_SEPARATORS: EmbedSeparatorPosition[] = [
  "top",
  "after-title",
  "after-description",
  "before-footer",
];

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
};

type GuildStyles = Partial<Record<EmbedTemplate, EmbedStyle>>;
type Store = Record<string, GuildStyles>;

const FILE_PATH = resolve(
  process.cwd(),
  "data",
  "embed-settings.json",
);

function readStore(): Store {
  try {
    const parsed: unknown = JSON.parse(
      readFileSync(FILE_PATH, "utf8"),
    );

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
  const style = getEmbedStyle(guildId, template);

  if (!style) {
    return embed;
  }

  const resolvedVariables: EmbedVariables = {
    ...inferEmbedVariables(embed),
    ...variables,
  };

  if (style.title !== undefined) {
    embed.setTitle(
      replaceEmbedVariables(
        style.title,
        resolvedVariables,
      ) || null,
    );
  }

  if (style.description !== undefined) {
    embed.setDescription(
      replaceEmbedVariables(
        style.description,
        resolvedVariables,
      ) || null,
    );
  }

  if (style.author !== undefined) {
    embed.setAuthor(
      style.author.name
        ? {
            name: replaceEmbedVariables(
              style.author.name,
              resolvedVariables,
            ),
            ...(style.author.url
              ? { url: style.author.url }
              : {}),
            ...(style.author.iconURL
              ? { iconURL: style.author.iconURL }
              : {}),
          }
        : null,
    );
  }

  if (style.footer !== undefined) {
    embed.setFooter(
      style.footer.text
        ? {
            text: replaceEmbedVariables(
              style.footer.text,
              resolvedVariables,
            ),
            ...(style.footer.iconURL
              ? { iconURL: style.footer.iconURL }
              : {}),
          }
        : null,
    );
  }

  if (style.image !== undefined) {
    embed.setImage(style.image || null);
  }

  if (style.thumbnail !== undefined) {
    embed.setThumbnail(style.thumbnail || null);
  }

  if (style.color !== undefined) {
    embed.setColor(style.color);
  }

  if (style.fields !== undefined) {
    embed.setFields(
      ...style.fields.map((field) => ({
        name: replaceEmbedVariables(
          field.name,
          resolvedVariables,
        ),
        value: replaceEmbedVariables(
          field.value,
          resolvedVariables,
        ),
        inline: field.inline,
      })),
    );
  }

  if (style.timestamp === true) {
    embed.setTimestamp();
  } else if (style.timestamp === false) {
    embed.setTimestamp(null);
  }

  (
    embed as import("discord.js").EmbedBuilder & {
      __gambliasSeparators?: EmbedSeparatorPosition[];
    }
  ).__gambliasSeparators = style.separators;

  const embedData = embed.toJSON();
  const snapshot: EmbedStyle = {
    ...(embedData.title ? { title: embedData.title } : {}),
    ...(embedData.description ? { description: embedData.description } : {}),
    ...(embedData.author ? { author: { name: embedData.author.name, ...(embedData.author.url ? { url: embedData.author.url } : {}), ...(embedData.author.icon_url ? { iconURL: embedData.author.icon_url } : {}) } } : {}),
    ...(embedData.footer ? { footer: { text: embedData.footer.text, ...(embedData.footer.icon_url ? { iconURL: embedData.footer.icon_url } : {}) } } : {}),
    ...(embedData.image?.url ? { image: embedData.image.url } : {}),
    ...(embedData.thumbnail?.url ? { thumbnail: embedData.thumbnail.url } : {}),
    ...(typeof embedData.color === "number" ? { color: embedData.color } : {}),
    ...(embedData.fields ? { fields: embedData.fields.map((field) => ({ name: field.name, value: field.value, inline: Boolean(field.inline) })) } : {}),
    ...(embedData.timestamp ? { timestamp: true } : {}),
    ...(style?.separators ? { separators: [...style.separators] } : {}),
  };
  const metadata = embed as import("discord.js").EmbedBuilder & { __gambliasTemplate?: EmbedTemplate; __gambliasSnapshot?: EmbedStyle };
  metadata.__gambliasTemplate = template;
  metadata.__gambliasSnapshot = snapshot;

  return embed;
}

const PUBLISHED_FILE_PATH = resolve(process.cwd(), "data", "embed-published.json");

function readPublishedStore(): Record<string, PublishedEmbedReference> {
  try {
    const parsed: unknown = JSON.parse(readFileSync(PUBLISHED_FILE_PATH, "utf8"));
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
