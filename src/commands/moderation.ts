import {
  ChatInputCommandInteraction,
  GuildMember,
  PermissionFlagsBits,
  SlashCommandBuilder,
} from "discord.js";
import { DatabaseSync } from "node:sqlite";
import { mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { v2Components } from "../discord/ui.js";

const dbPath = resolve(process.env.DATABASE_PATH?.trim() || "./data/bot.sqlite");
mkdirSync(dirname(dbPath), { recursive: true });
const db = new DatabaseSync(dbPath);
db.exec(`
  CREATE TABLE IF NOT EXISTS moderation_warnings (
    guild_id TEXT NOT NULL,
    user_id TEXT NOT NULL,
    count INTEGER NOT NULL DEFAULT 0,
    updated_at INTEGER NOT NULL,
    PRIMARY KEY (guild_id, user_id)
  ) STRICT;
`);

export const moderationCommands = [
  new SlashCommandBuilder().setName("warn").setDescription("Warn a server member.")
    .addUserOption(o => o.setName("member").setDescription("Member to warn").setRequired(true))
    .addStringOption(o => o.setName("reason").setDescription("Reason for the warning").setRequired(true).setMaxLength(800)),
  new SlashCommandBuilder().setName("timeout").setDescription("Temporarily timeout a member.")
    .addUserOption(o => o.setName("member").setDescription("Member to timeout").setRequired(true))
    .addIntegerOption(o => o.setName("minutes").setDescription("Duration in minutes (1-40320)").setRequired(true).setMinValue(1).setMaxValue(40320))
    .addStringOption(o => o.setName("reason").setDescription("Reason").setRequired(false).setMaxLength(800)),
  new SlashCommandBuilder().setName("ban").setDescription("Ban a member from this server.")
    .addUserOption(o => o.setName("member").setDescription("Member to ban").setRequired(true))
    .addStringOption(o => o.setName("reason").setDescription("Reason").setRequired(false).setMaxLength(800)),
  new SlashCommandBuilder().setName("unban").setDescription("Unban a user by ID.")
    .addStringOption(o => o.setName("user_id").setDescription("Discord user ID").setRequired(true))
    .addStringOption(o => o.setName("reason").setDescription("Reason").setRequired(false).setMaxLength(800)),
  new SlashCommandBuilder().setName("warnings").setDescription("Show a member's active warning count.")
    .addUserOption(o => o.setName("member").setDescription("Member").setRequired(true)),
  new SlashCommandBuilder().setName("clear_warnings").setDescription("Clear a member's warning count.")
    .addUserOption(o => o.setName("member").setDescription("Member").setRequired(true)),
];

function getCount(guildId: string, userId: string): number {
  const row = db.prepare("SELECT count FROM moderation_warnings WHERE guild_id=? AND user_id=?").get(guildId, userId) as {count:number}|undefined;
  return row?.count ?? 0;
}
function addWarning(guildId: string, userId: string): number {
  db.prepare(`INSERT INTO moderation_warnings(guild_id,user_id,count,updated_at) VALUES(?,?,1,?)
    ON CONFLICT(guild_id,user_id) DO UPDATE SET count=count+1,updated_at=excluded.updated_at`).run(guildId,userId,Date.now());
  return getCount(guildId,userId);
}
function resetWarnings(guildId: string,userId: string): void {
  db.prepare("DELETE FROM moderation_warnings WHERE guild_id=? AND user_id=?").run(guildId,userId);
}
function isHigher(actor: GuildMember, target: GuildMember): boolean {
  return actor.id !== target.id && target.id !== actor.guild.ownerId &&
    actor.roles.highest.comparePositionTo(target.roles.highest) > 0;
}
async function fail(i: ChatInputCommandInteraction, message: string) {
  await i.reply({ ...v2Components(`## لم يتم تنفيذ الأمر\n${message}`), ephemeral: true });
}
async function authorize(i: ChatInputCommandInteraction, permission: bigint): Promise<{actor:GuildMember; target:GuildMember}|null> {
  if (!i.guild || !i.member || !i.memberPermissions?.has(permission)) {
    await fail(i, "لا تملك صلاحية تنفيذ الإجراء ده.");
    return null;
  }
  const actor = await i.guild.members.fetch(i.user.id);
  const user = i.options.getUser("member", true);
  const target = await i.guild.members.fetch(user.id).catch(() => null);
  if (!target) { await fail(i, "العضو مش موجود في السيرفر."); return null; }
  if (!isHigher(actor,target)) { await fail(i, "مينفعش تنفذ الإجراء على عضو رتبته أعلى منك أو مساوية ليك أو على نفسك."); return null; }
  const me = await i.guild.members.fetchMe();
  if (me.roles.highest.comparePositionTo(target.roles.highest) <= 0) { await fail(i, "رتبة البوت لازم تكون أعلى من رتبة العضو."); return null; }
  return {actor,target};
}

export async function handleModerationInteraction(i: ChatInputCommandInteraction): Promise<boolean> {
  const name = i.commandName;
  if (!moderationCommands.some(c => c.name === name)) return false;
  if (!i.guild) { await fail(i,"الأمر ده لازم يتستخدم داخل سيرفر."); return true; }

  try {
    if (name === "warn") {
      const pair = await authorize(i,PermissionFlagsBits.ModerateMembers); if (!pair) return true;
      const reason = i.options.getString("reason",true);
      const count = addWarning(i.guild.id,pair.target.id);
      const autoTimeout = count >= 3;
      if (autoTimeout) {
        await pair.target.timeout(30*60*1000,"الوصول إلى ثلاثة تحذيرات");
        resetWarnings(i.guild.id,pair.target.id);
      }
      const text = autoTimeout
        ? `## 🚨 تم تسجيل التحذير الثالث\nالعضو: ${pair.target}\nبواسطة: ${pair.actor}\nالسبب: ${reason}\nتم تطبيق تايم أوت لمدة 30 دقيقة، وتم تصفير عداد التحذيرات.`
        : `## ⚠️ تم تسجيل تحذير\nالعضو: ${pair.target}\nبواسطة: ${pair.actor}\nالسبب: ${reason}\nعدد التحذيرات: **${count}/3**`;
      await i.reply(v2Components(text));
      return true;
    }
    if (name === "timeout") {
      const pair = await authorize(i,PermissionFlagsBits.ModerateMembers); if (!pair) return true;
      const minutes = i.options.getInteger("minutes",true);
      const reason = i.options.getString("reason") || "لم يتم تحديد سبب";
      await pair.target.timeout(minutes*60*1000,reason);
      await i.reply(v2Components(`## ⏱️ تم تطبيق Timeout\nالعضو: ${pair.target}\nبواسطة: ${pair.actor}\nالمدة: **${minutes} دقيقة**\nالسبب: ${reason}`));
      return true;
    }
    if (name === "ban") {
      const pair = await authorize(i,PermissionFlagsBits.BanMembers); if (!pair) return true;
      const reason = i.options.getString("reason") || "لم يتم تحديد سبب";
      await pair.target.ban({reason});
      await i.reply(v2Components(`## 🔨 تم حظر العضو\nالعضو: **${pair.target.user.tag}**\nبواسطة: ${pair.actor}\nالسبب: ${reason}`));
      return true;
    }
    if (name === "unban") {
      if (!i.memberPermissions?.has(PermissionFlagsBits.BanMembers)) { await fail(i,"لازم تكون معاك صلاحية Ban Members."); return true; }
      const userId = i.options.getString("user_id",true).trim();
      if (!/^\d{17,20}$/.test(userId)) { await fail(i,"اكتب Discord User ID صحيح."); return true; }
      const reason = i.options.getString("reason") || "لم يتم تحديد سبب";
      await i.guild.members.unban(userId,reason);
      await i.reply(v2Components(`## ✅ تم إلغاء الحظر\nالمستخدم: <@${userId}>\nبواسطة: ${i.user}\nالسبب: ${reason}`));
      return true;
    }
    if (name === "warnings") {
      if (!i.memberPermissions?.has(PermissionFlagsBits.ModerateMembers)) { await fail(i,"لازم تكون معاك صلاحية Moderate Members."); return true; }
      const user = i.options.getUser("member",true);
      await i.reply(v2Components(`## 📋 سجل التحذيرات\nالعضو: <@${user.id}>\nعدد التحذيرات: **${getCount(i.guild.id,user.id)}/3**`));
      return true;
    }
    if (name === "clear_warnings") {
      if (!i.memberPermissions?.has(PermissionFlagsBits.ModerateMembers)) { await fail(i,"لازم تكون معاك صلاحية Moderate Members."); return true; }
      const user = i.options.getUser("member",true);
      resetWarnings(i.guild.id,user.id);
      await i.reply(v2Components(`## ✅ تم تصفير التحذيرات\nالعضو: <@${user.id}>`));
      return true;
    }
  } catch (error) {
    console.error(`Moderation command ${name} failed:`,error);
    if (!i.replied && !i.deferred) await fail(i,"تأكد من صلاحيات البوت وترتيب الرتب وحاول مرة تانية.");
    else await i.followUp({ ...v2Components("حصل خطأ أثناء تنفيذ الأمر."), ephemeral:true });
  }
  return true;
}
