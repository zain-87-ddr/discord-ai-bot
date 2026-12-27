import {
  ChatInputCommandInteraction,
  GuildMember,
  PermissionFlagsBits,
  SlashCommandBuilder,
} from "discord.js";
import { v2Components } from "../discord/ui.js";
import { hasBotPermission } from "../permissions/permissions.ts";
import { getGuildTextLanguage } from "../i18n/runtime.ts";
import { addWarning, getWarningCount, getWarningRecords, removeWarning, resetWarnings } from "../warnings/store.ts";
import { sendWarnLog, sendMaxWarningLog } from "../logs/index.ts";
import { getWarningAction, WARNING_TIMEOUT_MS } from "../warnings/policy.ts";
import { sendModerationNotice } from "../moderation/dm.ts";

type ModerationPermission =
  | "moderation.warn"
  | "moderation.unwarn"
  | "moderation.timeout"
  | "moderation.untimeout"
  | "moderation.ban"
  | "moderation.unban";

const command = (name: string, description: string) =>
  new SlashCommandBuilder().setName(name).setDescription(description);

export const moderationCommands = [
  command("warn", "Warn a server member.")
    .addUserOption(o => o.setName("member").setDescription("Member to warn").setRequired(true))
    .addStringOption(o => o.setName("reason").setDescription("Reason for the warning").setRequired(true).setMaxLength(800)),
  command("unwarn", "Remove one active warning from a member.")
    .addUserOption(o => o.setName("member").setDescription("Member").setRequired(true))
    .addStringOption(o => o.setName("reason").setDescription("Reason").setRequired(false).setMaxLength(800)),
  command("timeout", "Temporarily timeout a member.")
    .addUserOption(o => o.setName("member").setDescription("Member to timeout").setRequired(true))
    .addIntegerOption(o => o.setName("minutes").setDescription("Duration in minutes (1-40320)").setRequired(true).setMinValue(1).setMaxValue(40320))
    .addStringOption(o => o.setName("reason").setDescription("Reason").setRequired(false).setMaxLength(800)),
  command("untimeout", "Remove a member's timeout.")
    .addUserOption(o => o.setName("member").setDescription("Member").setRequired(true))
    .addStringOption(o => o.setName("reason").setDescription("Reason").setRequired(false).setMaxLength(800)),
  command("ban", "Ban a member from this server.")
    .addUserOption(o => o.setName("member").setDescription("Member to ban").setRequired(true))
    .addStringOption(o => o.setName("reason").setDescription("Reason").setRequired(false).setMaxLength(800)),
  command("unban", "Unban a user by ID.")
    .addStringOption(o => o.setName("user_id").setDescription("Discord user ID").setRequired(true))
    .addStringOption(o => o.setName("reason").setDescription("Reason").setRequired(false).setMaxLength(800)),
  command("warnings", "Show a member's active warning count.")
    .addUserOption(o => o.setName("member").setDescription("Member").setRequired(true)),
  command("clear_warnings", "Clear a member's active warnings.")
    .addUserOption(o => o.setName("member").setDescription("Member").setRequired(true)),
];

function localized(language: "ar" | "en", ar: string, en: string): string {
  return language === "ar" ? ar : en;
}

async function replyFailure(
  i: ChatInputCommandInteraction,
  ar: string,
  en: string,
): Promise<void> {
  const language = i.guildId ? await getGuildTextLanguage(i.guildId) : "en";
  await i.reply({
    ...v2Components(`## ${localized(language, "لم يتم تنفيذ الأمر", "Command not completed")}\n${localized(language, ar, en)}`),
    ephemeral: true,
  });
}

function canModeratorManage(actor: GuildMember, target: GuildMember): boolean {
  if (target.id === actor.id || target.id === actor.guild.ownerId) return false;
  return actor.id === actor.guild.ownerId ||
    actor.roles.highest.comparePositionTo(target.roles.highest) > 0;
}

async function authorizeMember(
  i: ChatInputCommandInteraction,
  permission: ModerationPermission,
  discordPermission: bigint,
): Promise<{ actor: GuildMember; target: GuildMember } | null> {
  if (!i.guild || !i.memberPermissions?.has(discordPermission)) {
    await replyFailure(i, "لا تملك صلاحية Discord المطلوبة لتنفيذ الإجراء.", "You do not have the required Discord permission.");
    return null;
  }

  const actor = await i.guild.members.fetch(i.user.id);
  if (!hasBotPermission(i.guild.id, actor, permission)) {
    await replyFailure(i, "الرتبة بتاعتك مش مفعّل لها الإذن ده من مدير الصلاحيات.", "Your role has not been granted this permission in the Permission Manager.");
    return null;
  }

  const user = i.options.getUser("member", true);
  const target = await i.guild.members.fetch(user.id).catch(() => null);
  if (!target) {
    await replyFailure(i, "العضو مش موجود في السيرفر.", "That member is not in this server.");
    return null;
  }
  if (!canModeratorManage(actor, target)) {
    await replyFailure(i, "مينفعش تنفذ الإجراء على نفسك أو على عضو رتبته أعلى منك أو مساوية ليك أو على مالك السيرفر.", "You cannot act on yourself, the server owner, or a member with an equal or higher role.");
    return null;
  }

  const botMember = await i.guild.members.fetchMe();
  if (botMember.roles.highest.comparePositionTo(target.roles.highest) <= 0) {
    await replyFailure(i, "رتبة البوت لازم تكون أعلى من رتبة العضو.", "The bot's highest role must be above the target member's highest role.");
    return null;
  }
  if (!botMember.permissions.has(discordPermission)) {
    await replyFailure(i, "البوت مش معاه صلاحية Discord المطلوبة.", "The bot is missing the required Discord permission.");
    return null;
  }
  return { actor, target };
}

export async function handleModerationInteraction(i: ChatInputCommandInteraction): Promise<boolean> {
  const name = i.commandName;
  if (!moderationCommands.some(c => c.name === name)) return false;
  if (!i.guild) {
    await replyFailure(i, "الأمر ده لازم يتستخدم داخل سيرفر.", "This command must be used inside a server.");
    return true;
  }

  const language = await getGuildTextLanguage(i.guild.id);
  const t = (ar: string, en: string) => localized(language, ar, en);

  try {
    if (name === "warn") {
      const pair = await authorizeMember(i, "moderation.warn", PermissionFlagsBits.ModerateMembers);
      if (!pair) return true;
      const reason = i.options.getString("reason", true);
      const previousCount = await getWarningCount(i.guild.id, pair.target.id);
      const nextCount = Math.min(9, previousCount + 1);
      const botMember = await i.guild.members.fetchMe();
      if (nextCount === 9 && !botMember.permissions.has(PermissionFlagsBits.BanMembers)) {
        await replyFailure(i, "البوت محتاج صلاحية Ban Members قبل تسجيل التحذير التاسع.", "The bot needs Ban Members before recording the ninth warning.");
        return true;
      }
      const count = await addWarning(i.guild.id, pair.target.id, pair.actor.id, reason);
      let action = "";
      const warningAction = getWarningAction(count);
      if (warningAction === "ban") {
        await pair.target.ban({ reason: "Reached nine cumulative warnings within the four-day warning window." });
        action = t("تم حظر العضو تلقائيًا بعد 9 تحذيرات.", "Member automatically banned after 9 warnings.");
        await sendMaxWarningLog(i.guild, pair.target.user.username, pair.target.toString(), pair.target.id, pair.actor.toString());
      } else if (warningAction === "timeout") {
        await pair.target.timeout(WARNING_TIMEOUT_MS, `Reached ${count} cumulative warnings`);
        action = t("تم تطبيق تايم أوت لمدة 30 دقيقة. التحذيرات لم يتم تصفيرها.", "A 30-minute timeout was applied. Warnings were not reset.");
      }
      if (warningAction === "ban") {
        await sendModerationNotice(pair.target.user, i.guild, { kind: "ban", reason, count }, language);
      } else {
        await sendModerationNotice(pair.target.user, i.guild, { kind: "warn", reason, count, timeoutApplied: warningAction === "timeout" }, language);
      }
      await sendWarnLog(i.guild, pair.target.user.username, pair.target.toString(), pair.target.id, pair.actor.toString(), reason, count);
      const text = `## ⚠️ ${t("تم تسجيل تحذير", "Warning recorded")}\n${t("العضو", "Member")}: ${pair.target}\n${t("بواسطة", "Moderator")}: ${pair.actor}\n${t("السبب", "Reason")}: ${reason}\n${t("عدد التحذيرات", "Warnings")}: **${count}/9**${action ? `\n${t("الإجراء", "Action")}: ${action}` : ""}`;
      await i.reply(v2Components(text));
      return true;
    }

    if (name === "unwarn") {
      const pair = await authorizeMember(i, "moderation.unwarn", PermissionFlagsBits.ModerateMembers);
      if (!pair) return true;
      const count = await removeWarning(i.guild.id, pair.target.id);
      await i.reply(v2Components(count === 0
        ? `## ℹ️ ${t("لا يوجد تحذيرات لإزالتها", "There are no active warnings to remove")}\n${t("العضو", "Member")}: ${pair.target}`
        : `## ✅ ${t("تم إزالة تحذير", "Warning removed")}\n${t("العضو", "Member")}: ${pair.target}\n${t("بواسطة", "Moderator")}: ${pair.actor}\n${t("التحذيرات المتبقية", "Remaining warnings")}: **${count}/9**`));
      return true;
    }

    if (name === "timeout") {
      const pair = await authorizeMember(i, "moderation.timeout", PermissionFlagsBits.ModerateMembers);
      if (!pair) return true;
      const minutes = i.options.getInteger("minutes", true);
      const reason = i.options.getString("reason") || t("لم يتم تحديد سبب", "No reason provided");
      await pair.target.timeout(minutes * 60 * 1000, reason);
      await sendModerationNotice(pair.target.user, i.guild, { kind: "timeout", reason, duration: `${minutes} ${t("دقيقة", "minutes")}` }, language);
      await i.reply(v2Components(`## ⏱️ ${t("تم تطبيق تايم أوت", "Timeout applied")}\n${t("العضو", "Member")}: ${pair.target}\n${t("بواسطة", "Moderator")}: ${pair.actor}\n${t("المدة", "Duration")}: **${minutes} ${t("دقيقة", "minutes")}**\n${t("السبب", "Reason")}: ${reason}`));
      return true;
    }

    if (name === "untimeout") {
      const pair = await authorizeMember(i, "moderation.untimeout", PermissionFlagsBits.ModerateMembers);
      if (!pair) return true;
      const active = pair.target.communicationDisabledUntilTimestamp !== null &&
        pair.target.communicationDisabledUntilTimestamp > Date.now();
      if (!active) {
        await i.reply(v2Components(`## ℹ️ ${t("العضو مش عليه تايم أوت حاليًا", "This member is not currently timed out")}\n${t("العضو", "Member")}: ${pair.target}`));
        return true;
      }
      const reason = i.options.getString("reason") || t("تم إزالة التايم بواسطة مشرف", "Timeout removed by a moderator");
      await pair.target.timeout(null, reason);
      await i.reply(v2Components(`## ✅ ${t("تم إزالة التايم أوت", "Timeout removed")}\n${t("العضو", "Member")}: ${pair.target}\n${t("بواسطة", "Moderator")}: ${pair.actor}\n${t("السبب", "Reason")}: ${reason}`));
      return true;
    }

    if (name === "ban") {
      const pair = await authorizeMember(i, "moderation.ban", PermissionFlagsBits.BanMembers);
      if (!pair) return true;
      const reason = i.options.getString("reason") || t("لم يتم تحديد سبب", "No reason provided");
      await pair.target.ban({ reason });
      await sendModerationNotice(pair.target.user, i.guild, { kind: "ban", reason }, language);
      await i.reply(v2Components(`## 🔨 ${t("تم حظر العضو", "Member banned")}\n${t("العضو", "Member")}: **${pair.target.user.tag}**\n${t("بواسطة", "Moderator")}: ${pair.actor}\n${t("السبب", "Reason")}: ${reason}`));
      return true;
    }

    if (name === "unban") {
      const actor = await i.guild.members.fetch(i.user.id);
      if (!i.memberPermissions?.has(PermissionFlagsBits.BanMembers) ||
          !hasBotPermission(i.guild.id, actor, "moderation.unban")) {
        await replyFailure(i, "مش مسموح لك تستخدم صلاحية Unban.", "You do not have permission to use Unban.");
        return true;
      }
      const userId = i.options.getString("user_id", true).trim();
      if (!/^\d{17,20}$/.test(userId)) {
        await replyFailure(i, "اكتب Discord User ID صحيح.", "Enter a valid Discord user ID.");
        return true;
      }
      const botMember = await i.guild.members.fetchMe();
      if (!botMember.permissions.has(PermissionFlagsBits.BanMembers)) {
        await replyFailure(i, "البوت مش معاه صلاحية Ban Members.", "The bot is missing Ban Members permission.");
        return true;
      }
      const reason = i.options.getString("reason") || t("لم يتم تحديد سبب", "No reason provided");
      await i.guild.members.unban(userId, reason);
      await i.reply(v2Components(`## ✅ ${t("تم إلغاء الحظر", "User unbanned")}\n${t("المستخدم", "User")}: <@${userId}>\n${t("بواسطة", "Moderator")}: ${i.user}\n${t("السبب", "Reason")}: ${reason}`));
      return true;
    }

    if (name === "warnings") {
      const actor = await i.guild.members.fetch(i.user.id);
      if (!i.memberPermissions?.has(PermissionFlagsBits.ModerateMembers) ||
          !hasBotPermission(i.guild.id, actor, "moderation.warn")) {
        await replyFailure(i, "مش مسموح لك تعرض التحذيرات.", "You do not have permission to view warnings.");
        return true;
      }
      const user = i.options.getUser("member", true);
      const records = await getWarningRecords(i.guild.id, user.id);
      const details = records.slice(-10).reverse().map((warning, index) =>
        `**#${records.length - index} • ${warning.status.toUpperCase()}** • <t:${Math.floor(warning.issuedAt / 1000)}:F>\n${t("بواسطة", "By")}: ${warning.moderatorId === "legacy" ? "Legacy" : `<@${warning.moderatorId}>`}\n${t("السبب", "Reason")}: ${(warning.reason || "—").slice(0, 350)}`
      ).join("\n\n");
      await i.reply(v2Components(`## 📋 ${t("سجل التحذيرات", "Warning record")}\n${t("العضو", "Member")}: <@${user.id}>\n${t("عدد التحذيرات", "Warnings")}: **${records.filter((warning) => warning.status === "active").length}/9**\n\n${details || t("لا توجد تحذيرات نشطة.", "No active warnings.")}`));
      return true;
    }

    if (name === "clear_warnings") {
      const actor = await i.guild.members.fetch(i.user.id);
      if (!i.memberPermissions?.has(PermissionFlagsBits.ModerateMembers) ||
          !hasBotPermission(i.guild.id, actor, "moderation.warn")) {
        await replyFailure(i, "مش مسموح لك تصفّر التحذيرات.", "You do not have permission to clear warnings.");
        return true;
      }
      const user = i.options.getUser("member", true);
      await resetWarnings(i.guild.id, user.id);
      await i.reply(v2Components(`## ✅ ${t("تم تصفير التحذيرات", "Warnings cleared")}\n${t("العضو", "Member")}: <@${user.id}>`));
      return true;
    }
  } catch (error) {
    console.error(`Moderation command ${name} failed:`, error);
    if (!i.replied && !i.deferred) {
      await replyFailure(i, "تأكد من صلاحيات البوت وترتيب الرتب وحاول مرة تانية.", "Check the bot's permissions and role hierarchy, then try again.");
    } else {
      await i.followUp({ ...v2Components(t("حصل خطأ أثناء تنفيذ الأمر.", "An error occurred while executing the command.")), ephemeral: true });
    }
  }
  return true;
}
