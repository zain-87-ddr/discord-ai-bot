// @ts-nocheck
import { EmbedBuilder, Events, PermissionFlagsBits, type Client, type GuildMember, type Message } from "discord.js";
import { sendTemporaryReply } from "../cleanup/index.ts";
import { sendWarnLog, sendMaxWarningLog } from "../logs/index.ts";
import { hasBotPermission } from "../permissions/permissions.ts";
import { getLocalizedCommandRemainder } from "../i18n/command-names.ts";
import { getGuildTextLanguage } from "../i18n/runtime.ts";
import { localizeModerationText } from "../i18n/moderation.ts";
import { addWarning, getWarningCount, getWarningRecords, getRecentWarnings, initializeWarningStore } from "./store.ts";
import { MAX_WARNINGS, WARNING_TIMEOUT_MS, getWarningAction } from "./policy.ts";
import { sendModerationNotice } from "../moderation/dm.ts";
import { setWarningResetNotifier } from "./store.ts";


async function reply(message: Message, content: string) {
  const language = await getGuildTextLanguage(message.guild!.id);
  await sendTemporaryReply(message, localizeModerationText(content, language));
}

async function resolveTarget(message: Message, remainder: string) {
  const guild = message.guild;
  if (!guild) return { target: null, reason: remainder };
  const mention = remainder.match(/^<@!?(\d+)>/);
  if (mention) {
    const reason = remainder.slice(mention[0].length).trim();
    const target = await guild.members.fetch(mention[1]).catch(() => null);
    if (!target) await reply(message, "لم يتم العثور على العضو المذكور في السيرفر.");
    return { target, reason };
  }
  if (message.reference?.messageId) {
    const referenced = await message.fetchReference().catch(() => null);
    if (!referenced) {
      await reply(message, "لم يتم العثور على الرسالة التي قمت بالرد عليها.");
      return { target: null, reason: remainder };
    }
    const target = await guild.members.fetch(referenced.author.id).catch(() => null);
    if (!target) await reply(message, "صاحب الرسالة التي رددت عليها مش موجود في السيرفر.");
    return { target, reason: remainder };
  }
  return { target: null, reason: remainder };
}

function canModerate(actor: GuildMember, target: GuildMember) {
  if (target.id === actor.id || target.id === actor.guild.ownerId) return false;
  return actor.id === actor.guild.ownerId ||
    actor.roles.highest.comparePositionTo(target.roles.highest) > 0;
}

async function authorizeWarningCommand(message: Message) {
  if (!message.guild || !message.member || message.author.bot) return false;
  if (!hasBotPermission(message.guild.id, message.member, "moderation.warn")) {
    await reply(message, "❌ مش مسموح لك تستخدم Permission **Warn**.");
    return false;
  }
  return true;
}

function warningEmbed(member: GuildMember, moderator: GuildMember, reason: string, count: number, action?: string) {
  const embed = new EmbedBuilder()
    .setColor(action === "ban" ? 0xef4444 : action ? 0xf97316 : 0xf59e0b)
    .setTitle(action === "ban" ? "🚨 تم حظر العضو بسبب التحذيرات" : action ? "⏱️ تم تسجيل تحذير وتطبيق تايم أوت" : "⚠️ تم تسجيل تحذير")
    .setDescription("التحذيرات تراكمية ولا تُصفّر بعد التايم أوت.")
    .addFields(
      { name: "👤 العضو", value: member.toString(), inline: true },
      { name: "🛡️ بواسطة", value: moderator.toString(), inline: true },
      { name: "🔢 التحذيرات", value: `${count}/${MAX_WARNINGS}`, inline: true },
      { name: "📝 السبب", value: reason.slice(0, 1024) },
    )
    .setThumbnail(member.displayAvatarURL({ extension: "png", size: 256 }))
    .setTimestamp();
  if (action) embed.addFields({ name: "⚖️ الإجراء", value: action === "ban" ? "Ban تلقائي بعد 9 تحذيرات" : "Timeout لمدة 30 دقيقة بعد كل 3 تحذيرات" });
  return embed;
}

async function handleWarn(message: Message) {
  if (!await authorizeWarningCommand(message)) return;
  const remainder = await getLocalizedCommandRemainder(message.guild.id, message.content, "warn");
  if (remainder === null) return;

  const targets: GuildMember[] = [];
  let remaining = remainder.trim();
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

  if (!targets.length) {
    const resolved = await resolveTarget(message, remainder);
    if (resolved.target) targets.push(resolved.target);
    if (!remaining || !targets.length) {
      await reply(message, "استخدم الأمر بالمنشن أو بالرد على رسالة العضو، واكتب السبب بعد المنشنات.");
      return;
    }
    remaining = resolved.reason;
  }
  const reason = remaining.trim();
  if (!reason) {
    await reply(message, "اكتب سبب التحذير بعد كل المنشنات. مثال: warn @عضو1 @عضو2 إزعاج في الشات");
    return;
  }
  if (!message.channel.isSendable()) {
    await reply(message, "لا يمكن إرسال نتيجة التحذير في هذه القناة.");
    return;
  }

  const botMember = message.guild.members.me ?? await message.guild.members.fetchMe();
  const language = await getGuildTextLanguage(message.guild.id);
  const results: string[] = [];
  for (const target of targets) {
    try {
      if (!canModerate(message.member, target)) {
        results.push(`❌ ${target}: لا يمكنك تحذير نفسك أو عضو رتبته أعلى منك أو مساوية لك أو مالك السيرفر.`);
        continue;
      }
      const currentCount = await getWarningCount(message.guild.id, target.id);
      const nextCount = Math.min(MAX_WARNINGS, currentCount + 1);
      if (target.id === message.client.user?.id ||
          botMember.roles.highest.comparePositionTo(target.roles.highest) <= 0 ||
          !botMember.permissions.has(PermissionFlagsBits.ModerateMembers) ||
          (nextCount === MAX_WARNINGS && !botMember.permissions.has(PermissionFlagsBits.BanMembers))) {
        results.push(`❌ ${target}: البوت لا يملك الصلاحيات أو ترتيب الرتب المناسب.`);
        continue;
      }

      const count = await addWarning(message.guild.id, target.id, message.author.id, reason);
      const warningAction = getWarningAction(count);
      let action: string | undefined;
      if (warningAction === "ban") {
        await target.ban({ reason: "Reached nine cumulative warnings within the four-day warning window." });
        action = "ban";
        await sendModerationNotice(target.user, message.guild, { kind: "ban", reason, count }, language);
        await sendMaxWarningLog(message.guild, target.user.username, target.toString(), target.id, message.author.toString());
      } else {
        if (warningAction === "timeout") {
          await target.timeout(WARNING_TIMEOUT_MS, `Reached ${count} cumulative warnings`);
          action = "timeout";
        }
        await sendModerationNotice(target.user, message.guild, { kind: "warn", reason, count, timeoutApplied: action === "timeout" }, language);
      }
      await sendWarnLog(message.guild, target.user.username, target.toString(), target.id, message.author.toString(), reason, count);
      results.push(`${action === "ban" ? "🔨" : action === "timeout" ? "⏱️" : "⚠️"} ${target} — ${count}/${MAX_WARNINGS}${action === "ban" ? " (تم الحظر تلقائيًا)" : action === "timeout" ? " (تايم أوت 30 دقيقة)" : " (تم التحذير)"}`);
    } catch (error) {
      console.error(`Bulk warn failed for ${target.id}:`, error);
      results.push(`❌ ${target}: فشل التنفيذ بسبب صلاحيات Discord أو خطأ من المنصة.`);
    }
  }

  await message.channel.send({
    content: `**نتيجة التحذير الجماعي**\nالسبب: ${reason.slice(0, 500)}\n${results.join("\n")}`,
    allowedMentions: { parse: [] },
  });
}

async function handleWarns(message: Message) {
  if (!await authorizeWarningCommand(message)) return;
  const remainder = await getLocalizedCommandRemainder(message.guild.id, message.content, "warns");
  if (remainder === null) return;
  const { target } = await resolveTarget(message, remainder);
  if (!target) {
    await reply(message, "اكتب **warns @member** أو اعمل Reply على رسالة العضو ثم اكتب **warns**.");
    return;
  }
  const records = (await getWarningRecords(message.guild.id, target.id)).filter((warning) => warning.status === "active");
  const activeCount = await getWarningCount(message.guild.id, target.id);
  const language = await getGuildTextLanguage(message.guild.id);
  const embed = new EmbedBuilder()
    .setColor(0x5865f2)
    .setTitle(language === "ar" ? "📋 سجل تحذيرات العضو" : "📋 Member warning history")
    .setDescription(`${language === "ar" ? "العضو" : "Member"}: ${target}\n${language === "ar" ? "عدد التحذيرات النشطة" : "Active warnings"}: **${activeCount}/${MAX_WARNINGS}**`)
    .setTimestamp();
  if (!records.length) {
    embed.addFields({ name: language === "ar" ? "السجل" : "History", value: language === "ar" ? "لا توجد تحذيرات نشطة." : "No active warnings." });
  } else {
    for (const [index, warning] of records.slice(-10).reverse().entries()) {
      embed.addFields({
        name: `#${records.length - index} • ${warning.status.toUpperCase()} • <t:${Math.floor(warning.issuedAt / 1000)}:F>`,
        value: `${language === "ar" ? "بواسطة" : "By"}: ${warning.moderatorId === "legacy" ? (language === "ar" ? "سجل قديم" : "Legacy record") : `<@${warning.moderatorId}>`}\n${language === "ar" ? "السبب" : "Reason"}: ${(warning.reason || (language === "ar" ? "بدون سبب" : "No reason")).slice(0, 350)}`,
      });
    }
  }
  await message.channel.send({ embeds: [embed], allowedMentions: { parse: [] } });
}

async function handleLastWarnings(message: Message) {
  if (!await authorizeWarningCommand(message)) return;
  const remainder = await getLocalizedCommandRemainder(message.guild.id, message.content, "lastWarnings");
  if (remainder === null) return;
  const records = await getRecentWarnings(message.guild.id, 10);
  const language = await getGuildTextLanguage(message.guild.id);
  const embed = new EmbedBuilder()
    .setColor(0x5865f2)
    .setTitle(language === "ar" ? "🕘 آخر 10 تحذيرات في السيرفر" : "🕘 Last 10 server warnings")
    .setTimestamp();
  if (!records.length) {
    embed.setDescription(language === "ar" ? "لا توجد تحذيرات مسجلة في السيرفر." : "No warnings recorded in this server.");
  } else {
    embed.setDescription(language === "ar" ? "أحدث التحذيرات المسجلة في السيرفر:" : "Most recent warnings in this server:");
    for (const [index, warning] of records.entries()) {
      embed.addFields({
        name: `#${index + 1} • ${warning.status.toUpperCase()} • <t:${Math.floor(warning.issuedAt / 1000)}:R>`,
        value: `${language === "ar" ? "العضو" : "Member"}: <@${warning.memberId}> • ${language === "ar" ? "بواسطة" : "By"}: ${warning.moderatorId === "legacy" ? "Legacy" : `<@${warning.moderatorId}>`}\n${language === "ar" ? "السبب" : "Reason"}: ${(warning.reason || "—").slice(0, 350)}`,
      });
    }
  }
  await message.channel.send({ embeds: [embed], allowedMentions: { parse: [] } });
}

export function registerWarningSystem(client: Client) {
  setWarningResetNotifier(async (guildId, memberId) => {
    if (!client.isReady()) await new Promise<void>((resolve) => client.once(Events.ClientReady, () => resolve()));
    const guild = await client.guilds.fetch(guildId).catch(() => null);
    if (!guild) return;
    const user = await client.users.fetch(memberId).catch(() => null);
    if (!user) return;
    const language = await getGuildTextLanguage(guildId);
    await sendModerationNotice(user, guild, { kind: "warnings_reset" }, language);
  });
  void initializeWarningStore().catch((error) => console.error("Could not initialize warning store:", error));
  client.on(Events.MessageCreate, async (message) => {
    if (!message.guild || message.author.bot) return;
    try {
      const last = await getLocalizedCommandRemainder(message.guild.id, message.content, "lastWarnings");
      if (last !== null) return await handleLastWarnings(message);
      const warns = await getLocalizedCommandRemainder(message.guild.id, message.content, "warns");
      if (warns !== null) return await handleWarns(message);
      await handleWarn(message);
    } catch (error) {
      console.error("Warning system error:", error);
      const isWarningCommand = await getLocalizedCommandRemainder(message.guild.id, message.content, "warn");
      if (isWarningCommand !== null) await reply(message, "حدث خطأ أثناء تنفيذ التحذير. يرجى مراجعة صلاحيات البوت والمحاولة مرة أخرى.");
    }
  });
}
