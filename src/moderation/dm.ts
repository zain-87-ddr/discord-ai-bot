import { EmbedBuilder, type Guild, type User } from "discord.js";

export type ModerationNotice =
  | { kind: "warn"; reason: string; count: number; timeoutApplied?: boolean }
  | { kind: "timeout"; reason: string; duration: string; count?: number }
  | { kind: "ban"; reason: string; count?: number }
  | { kind: "warnings_reset" };

export async function sendModerationNotice(
  user: User,
  guild: Guild,
  notice: ModerationNotice,
  language: "ar" | "en" = "ar",
): Promise<boolean> {
  const isArabic = language === "ar";
  const title = notice.kind === "warn"
    ? (notice.kind === "warn" && notice.timeoutApplied ? (isArabic ? "⏱️ تحذير مع تطبيق Timeout" : "⏱️ Warning and timeout applied") : (isArabic ? "⚠️ تم تحذيرك في السيرفر" : "⚠️ You received a server warning"))
    : notice.kind === "timeout"
      ? (isArabic ? "⏱️ تم تطبيق Timeout عليك" : "⏱️ You were timed out")
      : notice.kind === "ban"
        ? (isArabic ? "🔨 تم حظرك من السيرفر" : "🔨 You were banned from the server")
        : (isArabic ? "✅ تم تصفير تحذيراتك" : "✅ Your warnings have been reset");
  const embed = new EmbedBuilder()
    .setColor(notice.kind === "ban" ? 0xef4444 : notice.kind === "warnings_reset" ? 0x22c55e : 0xf59e0b)
    .setTitle(title)
    .setDescription(isArabic
      ? `السيرفر: **${guild.name}**`
      : `Server: **${guild.name}**`)
    .setTimestamp();
  if (notice.kind === "warn") {
    embed.addFields(
      { name: isArabic ? "السبب" : "Reason", value: notice.reason.slice(0, 900) || (isArabic ? "لم يتم تحديد سبب" : "No reason provided") },
      { name: isArabic ? "عدد التحذيرات الحالية" : "Current warning count", value: `${notice.count}/9`, inline: true },
      ...(notice.timeoutApplied ? [{ name: isArabic ? "الإجراء" : "Action", value: isArabic ? "تم تطبيق Timeout لمدة 30 دقيقة." : "A 30-minute timeout was applied." }] : []),
    );
  } else if (notice.kind === "timeout") {
    embed.addFields(
      { name: isArabic ? "المدة" : "Duration", value: notice.duration, inline: true },
      { name: isArabic ? "السبب" : "Reason", value: notice.reason.slice(0, 900) || (isArabic ? "لم يتم تحديد سبب" : "No reason provided") },
      ...(notice.count ? [{ name: isArabic ? "عدد التحذيرات" : "Warnings", value: `${notice.count}/9`, inline: true }] : []),
    );
  } else if (notice.kind === "ban") {
    embed.addFields(
      { name: isArabic ? "السبب" : "Reason", value: notice.reason.slice(0, 900) || (isArabic ? "لم يتم تحديد سبب" : "No reason provided") },
      ...(notice.count ? [{ name: isArabic ? "عدد التحذيرات" : "Warnings", value: `${notice.count}/9`, inline: true }] : []),
    );
  } else {
    embed.setDescription(isArabic
      ? `تم تصفير جميع تحذيراتك النشطة في سيرفر **${guild.name}**. عدد تحذيراتك الحالية الآن: **0**.`
      : `All your active warnings in **${guild.name}** have been cleared. Your current warning count is now **0**.`);
  }
  try {
    await user.send({ embeds: [embed] });
    return true;
  } catch (error) {
    console.warn(`Could not DM moderation notice to user ${user.id} in guild ${guild.id}:`, error);
    return false;
  }
}
