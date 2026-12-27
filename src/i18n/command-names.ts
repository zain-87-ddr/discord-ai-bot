
import {
  getGuildLanguageOrDefault,
} from "../settings/guild-settings.ts";

import type {
  GuildLanguage,
} from "../settings/guild-settings.ts";

/**
 * Central command aliases.
 * Both Arabic and English aliases are accepted; response language remains guild-specific.
 */
export const COMMAND_ALIASES = {
  warn: {
    ar: "ورن",
    en: "warn",
  },
  warns: {
    ar: "التحذيرات",
    en: "warns",
  },
  lastWarnings: {
    ar: "اخر التحذيرات",
    en: "last w",
  },
  timeout: {
    ar: "تايم",
    en: "t",
  },
  removeWarn: {
    ar: "انورن",
    en: "unw",
  },
  removeTimeout: {
    ar: "انتايم",
    en: "unt",
  },
  ban: {
    ar: "بان",
    en: "ban",
  },
  unban: {
    ar: "انبان",
    en: "unban",
  },
  clear: {
    ar: ".مسح",
    en: ".clear",
  },
  giveRole: {
    ar: ".رول",
    en: ".role",
  },
  removeRole: {
    ar: ".انرول",
    en: ".unrole",
  },
  nickname: {
    ar: "n",
    en: "n",
  },
  say: {
    ar: "ساي",
    en: "say",
  },
  lock: {
    ar: "قفل",
    en: "lock",
  },
  unlock: {
    ar: "فتح",
    en: "unlock",
  },
} as const satisfies Record<
  string,
  Record<GuildLanguage, string>
>;

export type CommandAliasKey = keyof typeof COMMAND_ALIASES;

const EXTRA_COMMAND_ALIASES: Partial<Record<CommandAliasKey, Record<GuildLanguage, string[]>>> = {
  timeout: { ar: ["تايم اوت"], en: ["timeout"] },
  removeWarn: { ar: ["إزالة تحذير", "ازالة تحذير"], en: ["unwarn", "remove-warn"] },
  removeTimeout: { ar: ["إزالة تايم", "ازالة تايم"], en: ["untimeout", "remove-timeout"] },
  warn: { ar: ["تحذير"], en: ["warning"] },
  warns: { ar: ["تحذيرات", "سجل التحذيرات"], en: ["warnings"] },
  lastWarnings: { ar: ["آخر التحذيرات", "اخر 10 تحذيرات"], en: ["last warnings", "last-w"] },
  ban: { ar: ["حظر"], en: [] },
  unban: { ar: ["إلغاء بان", "الغاء بان"], en: ["pardon"] },
};
function isCommandAliasKey(
  value: string,
): value is CommandAliasKey {
  return Object.prototype.hasOwnProperty.call(
    COMMAND_ALIASES,
    value,
  );
}

/**
 * Gets the active command name for a guild.
 */
export async function getGuildCommandAlias(
  guildId: string,
  command: CommandAliasKey,
): Promise<string> {
  const language = await getGuildLanguageOrDefault(guildId);

  return COMMAND_ALIASES[command][language];
}

/**
 * Reads a command and returns its arguments.
 *
 * New usage:
 * getLocalizedCommandRemainder(guildId, content, "warn")
 *
 * Legacy usage remains supported:
 * getLocalizedCommandRemainder(guildId, content, "ورن", "warn")
 *
 * Returns null when the command does not match the guild language.
 */
export async function getLocalizedCommandRemainder(
  guildId: string,
  content: string,
  commandOrArabic: CommandAliasKey | string,
  englishCommand?: string,
): Promise<string | null> {
  await getGuildLanguageOrDefault(guildId);

  let candidates: string[];
  if (englishCommand === undefined && isCommandAliasKey(commandOrArabic)) {
    const aliases = COMMAND_ALIASES[commandOrArabic];
    const extras = EXTRA_COMMAND_ALIASES[commandOrArabic];
    candidates = [
      aliases.ar,
      aliases.en,
      ...(extras?.ar ?? []),
      ...(extras?.en ?? []),
    ];
  } else if (englishCommand !== undefined) {
    candidates = [commandOrArabic, englishCommand];
  } else {
    return null;
  }

  // Accept the legacy aliases in either server language. The server language
  // controls response text, not whether a moderator can invoke a command.
  const normalizedContent = content.trimStart();
  const variants = [normalizedContent];
  if (/^[!?.-]/u.test(normalizedContent)) {
    variants.push(normalizedContent.slice(1).trimStart());
  }

  for (const variant of variants) {
    for (const alias of [...new Set(candidates)].sort((a, b) => b.length - a.length)) {
      if (!variant.slice(0, alias.length).toLocaleLowerCase().startsWith(alias.toLocaleLowerCase())) continue;
      const remainder = variant.slice(alias.length);
      if (remainder.length > 0 && !/^\s/u.test(remainder)) continue;
      return remainder.trim();
    }
  }

  return null;
}
