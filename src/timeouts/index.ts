// @ts-nocheck
import {
  EmbedBuilder,
  Events,
  PermissionFlagsBits,
  type Client,
  type GuildMember,
  type Message,
} from "discord.js";

import { sendTemporaryReply } from "../cleanup/index.js";
import { sendTimeoutLog } from "../logs/index.ts";
import { hasBotPermission } from "../permissions/permissions.ts";
import { applyEmbedStyle } from "../embeds/store.ts";
import { createUndoRow } from "../moderation/undo.ts";
import { sendModerationNotice } from "../moderation/dm.ts";
import { getLocalizedCommandRemainder } from "../i18n/command-names.ts";
import { getGuildTextLanguage } from "../i18n/runtime.ts";
import {
  localizeModerationEmbed,
  localizeModerationText,
} from "../i18n/moderation.ts";
import type { GuildLanguage } from "../settings/guild-settings.ts";

const DEFAULT_TIMEOUT_MS = 5 * 60 * 1000;
const MAX_TIMEOUT_MS = 28 * 24 * 60 * 60 * 1000;

type TimeoutTarget = {
  target: GuildMember | null;
  reason: string;
  referencedMessage?: Message;
};

type ParsedDuration = {
  durationMs: number;
  label: string;
};

async function reply(message: Message, content: string) {
  const language = await getGuildTextLanguage(message.guild!.id);

  await sendTemporaryReply(
    message,
    localizeModerationText(content, language),
  );
}

function timeoutEmbed(
  member: GuildMember,
  moderator: GuildMember,
  durationLabel: string,
  reason: string,
) {
  return new EmbedBuilder()
    .setColor(0x5865f2)
    .setTitle("⏱️ تم إعطاء تايم أوت")
    .addFields(
      {
        name: "👤 العضو",
        value: member.toString(),
        inline: true,
      },
      {
        name: "🛡️ بواسطة",
        value: moderator.toString(),
        inline: true,
      },
      {
        name: "⏳ المدة",
        value: durationLabel,
        inline: true,
      },
      {
        name: "📝 السبب",
        value: reason.slice(0, 1024),
        inline: false,
      },
    )
    .setThumbnail(
      member.displayAvatarURL({
        extension: "png",
        size: 256,
      }),
    )
    .setTimestamp();
}

function formatDuration(
  value: number,
  unit: "m" | "h" | "d",
  language: GuildLanguage,
) {
  if (unit === "m") {
    return language === "ar"
      ? value === 1
        ? "دقيقة واحدة"
        : `${value} دقائق`
      : `${value} ${value === 1 ? "minute" : "minutes"}`;
  }

  if (unit === "h") {
    return language === "ar"
      ? value === 1
        ? "ساعة واحدة"
        : `${value} ساعات`
      : `${value} ${value === 1 ? "hour" : "hours"}`;
  }

  return language === "ar"
    ? value === 1
      ? "يوم واحد"
      : `${value} أيام`
    : `${value} ${value === 1 ? "day" : "days"}`;
}

function parseDuration(
  input: string,
  language: GuildLanguage,
): ParsedDuration | null {
  const firstToken = input.split(/\s+/, 1)[0] ?? "";
  const durationMatch = firstToken.match(/^(\d+)([mhd])$/i);

  if (!durationMatch) {
    if (/^\d+\D+$/i.test(firstToken)) {
      return null;
    }

    return {
      durationMs: DEFAULT_TIMEOUT_MS,
      label: language === "ar" ? "5 دقائق" : "5 minutes",
    };
  }

  const value = Number(durationMatch[1]);

  const unit = durationMatch[2].toLowerCase() as
    | "m"
    | "h"
    | "d";

  const multiplier =
    unit === "m"
      ? 60 * 1000
      : unit === "h"
        ? 60 * 60 * 1000
        : 24 * 60 * 60 * 1000;

  const durationMs = value * multiplier;

  if (
    !Number.isSafeInteger(durationMs) ||
    durationMs <= 0 ||
    durationMs > MAX_TIMEOUT_MS
  ) {
    return null;
  }

  return {
    durationMs,
    label: formatDuration(value, unit, language),
  };
}

async function resolveTarget(
  message: Message,
  input: string,
): Promise<TimeoutTarget> {
  const guild = message.guild;

  if (!guild) {
    return {
      target: null,
      reason: input,
    };
  }

  const mention = input.match(/^<@!?(\d+)>/);

  if (mention) {
    try {
      return {
        target: await guild.members.fetch(mention[1]),
        reason: input.slice(mention[0].length).trim(),
      };
    } catch {
      await reply(
        message,
        "لم يتم العثور على العضو المذكور في السيرفر.",
      );

      return {
        target: null,
        reason: "",
      };
    }
  }

  if (message.reference?.messageId) {
    try {
      const referencedMessage = await message.fetchReference();

      return {
        target: await guild.members.fetch(
          referencedMessage.author.id,
        ),
        reason: input,
        referencedMessage,
      };
    } catch {
      await reply(
        message,
        "لم يتم العثور على العضو صاحب الرسالة التي تم الرد عليها.",
      );

      return {
        target: null,
        reason: "",
      };
    }
  }

  return {
    target: null,
    reason: input,
  };
}

async function handleTimeout(message: Message) {
  if (!message.guild || !message.member || message.author.bot) return;
  const input = await getLocalizedCommandRemainder(message.guild.id, message.content, "timeout");
  if (input === null) return;

  const moderator = message.member;
  const language = await getGuildTextLanguage(message.guild.id);
  if (!hasBotPermission(message.guild.id, moderator, "moderation.timeout")) {
    await reply(message, "❌ مش مسموح لك تستخدم Permission **Timeout**.");
    return;
  }

  const targets: GuildMember[] = [];
  let remaining = input.trim();
  const seen = new Set<string>();
  while (true) {
    const match = remaining.match(/^<@!?(\d+)>\s*/);
    if (!match) break;
    remaining = remaining.slice(match[0].length);
    if (!seen.has(match[1])) {
      seen.add(match[1]);
      const member = await message.guild.members.fetch(match[1]).catch(() => null);
      if (member) targets.push(member);
    }
  }

  let referencedMessage: Message | undefined;
  if (!targets.length) {
    const resolved = await resolveTarget(message, input);
    if (resolved.target) {
      targets.push(resolved.target);
      referencedMessage = resolved.referencedMessage;
    }
    remaining = resolved.reason;
  }
  if (!targets.length) {
    await reply(message, "يرجى ذكر عضو واحد أو أكثر بعد الأمر، أو الرد على رسالة العضو.");
    return;
  }

  const parsedDuration = parseDuration(remaining, language);
  if (!parsedDuration) {
    await reply(message, "⏱️ مدة التايم غير صالحة. استخدم 5m أو 10m أو 30m أو 1h أو 1d، وبحد أقصى 28 يومًا.");
    return;
  }
  const reasonInput = remaining.replace(/^\d+[mhd](?:\s+|$)/i, "").trim();
  if (!reasonInput) {
    await reply(message, "اكتب سبب التايم بعد المنشنات والمدة.");
    return;
  }
  if (!message.channel.isSendable()) {
    await reply(message, "لا يمكن إرسال نتيجة التايم في هذه القناة.");
    return;
  }

  const botMember = message.guild.members.me ?? await message.guild.members.fetchMe();
  const results: string[] = [];
  for (const target of targets) {
    try {
      if (target.id === moderator.id || target.id === message.guild.ownerId ||
          moderator.roles.highest.comparePositionTo(target.roles.highest) <= 0) {
        results.push(`❌ ${target}: لا يمكنك عمل تايم لنفسك أو لمالك السيرفر أو لعضو رتبته أعلى أو مساوية.`);
        continue;
      }
      if (target.id === message.client.user?.id ||
          target.permissions.has(PermissionFlagsBits.Administrator) ||
          !botMember.permissions.has(PermissionFlagsBits.ModerateMembers) ||
          botMember.roles.highest.comparePositionTo(target.roles.highest) <= 0) {
        results.push(`❌ ${target}: البوت لا يستطيع تطبيق التايم بسبب الصلاحيات أو ترتيب الرتب.`);
        continue;
      }

      const previousTimeoutUntil = target.communicationDisabledUntilTimestamp;
      await target.timeout(parsedDuration.durationMs, reasonInput.slice(0, 512));
      await sendModerationNotice(target.user, message.guild, { kind: "timeout", reason: reasonInput, duration: parsedDuration.label }, language);
      await sendTimeoutLog(message.guild, target.user.username, target.toString(), target.id, moderator.toString(), parsedDuration.label, reasonInput);

      const embed = localizeModerationEmbed(
        applyEmbedStyle(message.guild.id, "timeout", timeoutEmbed(target, moderator, parsedDuration.label, reasonInput), {
          member: target.toString(), moderator: moderator.toString(), reason: reasonInput, duration: parsedDuration.label,
        }),
        language,
      );
      const undoRow = createUndoRow({
        kind: "timeout", guildId: message.guild.id, targetId: target.id, moderatorId: moderator.id,
        reason: reasonInput, previousTimeoutUntil,
      });
      await message.channel.send({ embeds: [embed], components: [undoRow] });
      results.push(`⏱️ ${target} — تم تطبيق تايم ${parsedDuration.label}`);
    } catch (error) {
      console.error(`Bulk timeout failed for ${target.id}:`, error);
      results.push(`❌ ${target}: فشل التنفيذ بسبب الصلاحيات أو خطأ من Discord.`);
    }
  }

  if (referencedMessage) {
    try { await referencedMessage.delete(); } catch { /* optional cleanup */ }
  }
  await message.channel.send({
    content: `**نتيجة التايم الجماعي**\nالمدة: ${parsedDuration.label}\nالسبب: ${reasonInput.slice(0, 500)}\n${results.join("\n")}`,
    allowedMentions: { parse: [] },
  });
}

export function registerTimeoutSystem(client: Client) {
  client.on(
    Events.MessageCreate,
    async (message) => {
      try {
        await handleTimeout(message);
      } catch (error) {
        console.error(
          "Timeout system error:",
          error,
        );

        if (message.guild && message.member) {
          const input = await getLocalizedCommandRemainder(
            message.guild.id,
            message.content,
            "timeout",
          );

          if (input !== null) {
            await reply(
              message,
              "حدث خطأ أثناء تنفيذ التايم. يرجى المحاولة مرة أخرى.",
            );
          }
        }
      }
    },
  );
}
