// @ts-nocheck
import {
  ChannelType,
  PermissionFlagsBits,
} from "discord.js";
import { resolveAdminTier } from "../permissions/role-access.ts";
import type { RoleConfigStore } from "../storage/role-config-store.ts";
import { addWarning, getWarningCount, removeWarning, resetWarnings } from "../warnings/store.ts";
import { getWarningAction, WARNING_TIMEOUT_MS } from "../warnings/policy.ts";
import { sendModerationNotice } from "../moderation/dm.ts";
import { getGuildTextLanguage } from "../i18n/runtime.ts";
import { canManageMemberByHierarchy } from "../moderation/hierarchy.ts";
import { setAutoRole } from "../autorole/autorole.ts";

function normalize(value: string): string {
  return value.normalize("NFKC").toLocaleLowerCase().replace(/[\s_\-]+/gu, " ").trim();
}

/** Avoid a second model request for ordinary questions and coding chats. */
export function isPotentialAIActionRequest(prompt: string): boolean {
  const text = normalize(prompt);
  if (!text) return false;

  // Questions asking for information or instructions must stay in the normal AI chat.
  if (/^(?:how|what|why|when|where|who|which|explain|tell me|describe|can i|هل|ازاي|إزاي|كيف|ليه|لماذا|ما هو|ما هي|اشرح|قولي|قول لي|عايز افهم|عايز اعرف)\b?/iu.test(text)) {
    return false;
  }

  // Only an explicit command at the beginning counts as an action request.
  // Mentioning a server object (role/channel/member) by itself is not an action.
  const englishCommand = /^(?:(?:please|can you|could you)\s+)?(?:add|remove|give|take|create|delete|ban|unban|kick|warn|unwarn|timeout|untimeout|lock|unlock|rename|set|change|edit|clear|reset|publish|post|send)\b(?:\s|$)/iu;
  const arabicCommand = /^(?:(?:من فضلك|لو سمحت|ممكن)\s+)?(?:اقفل|افتح|اقفللي|افتحلي|امنع|اسمح|غير|غيّر|بدل|بدّل|عدل|عدّل|اعمل|اعملي|انشئ|أنشئ|ضيف|اضف|احذف|امسح|شيل|ادي|اسحب|حذر|حذّر|انذر|ابند|بند|اطرد|ظبط|خلّي|خلي|حدد|عيّن|انشر|ابعت|اكتب|نظم|رتب|امسح|صفّر)\b/iu;
  return englishCommand.test(text) || arabicCommand.test(text);
}


async function resolveMember(message, target) {
  if (!target) return message.mentions.members?.first() ?? null;
  const id = target.match(/^<@!?(\d{17,20})>$/)?.[1] ?? target.match(/\b(\d{17,20})\b/)?.[1];
  if (id) return message.guild.members.cache.get(id) ?? null;
  const key = normalize(target.replace(/^@/, ""));
  const matches = message.guild.members.cache.filter(member =>
    [member.user.username, member.user.globalName, member.displayName].filter(Boolean).some(name => normalize(name) === key)
  );
  if (matches.size === 1) return matches.first();
  if (matches.size > 1) return null;
  try {
    const fetched = await message.guild.members.fetch({ query: target.replace(/^@/, ""), limit: 5 });
    const exact = fetched.filter(member =>
      [member.user.username, member.user.globalName, member.displayName].filter(Boolean).some(name => normalize(name) === key)
    );
    return exact.size === 1 ? exact.first() : null;
  } catch {
    return null;
  }
}

function resolveChannel(message, target) {
  if (!target || /^(?:دي|هنا|this|here|current channel)$/iu.test(target.trim())) return message.channel;
  const id = target.match(/^<#(\d{17,20})>$/)?.[1] ?? target.match(/\b(\d{17,20})\b/)?.[1];
  if (id) return message.guild.channels.cache.get(id) ?? null;
  const key = normalize(target.replace(/^#/, ""));
  const matches = message.guild.channels.cache.filter(channel => normalize(channel.name) === key);
  return matches.size === 1 ? matches.first() : null;
}

function resolveRole(message, target) {
  if (!target) return null;
  const id = target.match(/^<@&(\d{17,20})>$/)?.[1] ?? target.match(/\b(\d{17,20})\b/)?.[1];
  if (id) return message.guild.roles.cache.get(id) ?? null;
  const key = normalize(target.replace(/^@/, ""));
  const matches = message.guild.roles.cache.filter(role => normalize(role.name) === key);
  return matches.size === 1 ? matches.first() : null;
}

function contextFor(message): string {
  const members = message.guild.members.cache
    .filter(member => !member.user.bot)
    .map(member => `${member.displayName} (@${member.user.username}) [${member.id}]`)
    .slice(0, 80);
  const channels = message.guild.channels.cache
    .map(channel => `#${channel.name} [${channel.id}]`)
    .slice(0, 80);
  const roles = message.guild.roles.cache
    .filter(role => role.id !== message.guild.id)
    .map(role => `@${role.name} [${role.id}]`)
    .slice(0, 80);
  const mentions = message.mentions.members?.map(member => `${member.displayName} [${member.id}]`) ?? [];
  return [
    `Guild: ${message.guild.name}`,
    `Current channel: #${message.channel.name} [${message.channelId}]`,
    `Explicitly mentioned members: ${mentions.join(", ") || "none"}`,
    `Members: ${members.join("; ")}`,
    `Channels: ${channels.join("; ")}`,
    `Roles: ${roles.join("; ")}`,
  ].join("\n");
}

function requirePermission(message, discordPermission) {
  if (!message.member.permissions.has(discordPermission)) {
    throw new Error("مش معاك صلاحية Discord المطلوبة لتنفيذ الطلب ده.");
  }
  const bot = message.guild.members.me;
  if (!bot?.permissions.has(discordPermission)) {
    throw new Error("البوت نفسه مش معاه صلاحية Discord المطلوبة.");
  }
}

export async function handleAIActionRequest(message, provider, prompt, roleConfigStore: RoleConfigStore): Promise<boolean> {
  if (!message.guild || !message.member || !provider?.generateActionPlan) return false;
  const normalizedPrompt = normalize(prompt);
  const clearAllWarnings = /(?:\b(?:remove|clear)\s+(?:all\s+)?warns?\b|\bremove\s+all\s+warnings\b|امسح\s+(?:كل\s+)?(?:ال)?(?:تحذيرات|ورنات)|شيل\s+(?:كل\s+)?(?:ال)?(?:تحذيرات|ورنات)|صفّر\s+(?:كل\s+)?(?:ال)?(?:تحذيرات|ورنات))/iu.test(normalizedPrompt);
  if (clearAllWarnings) {
    let target = message.mentions.members?.first() ?? null;
    if (!target && message.reference?.messageId) {
      const referenced = await message.fetchReference().catch(() => null);
      if (referenced && !referenced.author.bot) target = await message.guild.members.fetch(referenced.author.id).catch(() => null);
    }
    if (!target) {
      await message.reply({ content: "حدد العضو بمنشن أو اعمل Reply على رسالته، ثم اكتب remove warns أو امسح كل التحذيرات.", allowedMentions: { repliedUser: false } });
      return true;
    }
    return executeAIActionPlan(message, { action: "clear_warnings", target: target.id }, roleConfigStore);
  }

  let plan;
  try {
    plan = await provider.generateActionPlan(prompt, contextFor(message));
  } catch (error) {
    console.error("AI action planning failed:", error);
    await message.reply({
      content: "مش قادر أحوّل طلبك لخطة تنفيذ واضحة دلوقتي. جرّب تصيغ المطلوب بشكل أبسط أو قسّمه لخطوات.",
      allowedMentions: { repliedUser: false },
    });
    return true;
  }
  const steps = Array.isArray(plan?.steps) ? plan.steps : [plan];
  if (steps.length > 5) {
    await message.reply({ content: "الطلب كبير جدًا للتنفيذ مرة واحدة. قسّمه إلى 5 خطوات أو أقل.", allowedMentions: { repliedUser: false } });
    return true;
  }
  for (const step of steps) {
    const handled = await executeAIActionPlan(message, step, roleConfigStore);
    if (!handled) return true;
  }
  return true;
}

async function executeAIActionPlan(message, plan, roleConfigStore: RoleConfigStore): Promise<boolean> {
  if (!plan || plan.action === "none") {
    if (plan?.reply) await message.reply({ content: plan.reply, allowedMentions: { repliedUser: false } });
    return Boolean(plan?.reply);
  }

  const tier = resolveAdminTier(message.member, roleConfigStore);
  const staffActions = new Set(["lock_channel", "unlock_channel", "nickname", "warn", "unwarn", "timeout", "untimeout", "say"]);
  if (tier === "none" || (tier === "staff" && !staffActions.has(plan.action))) {
    await message.reply({ content: tier === "none"
      ? "أقدر أجاوب على أسئلتك وأشرحلك تعمل إيه، لكن تنفيذ الأوامر الإدارية متاح للإدارة فقط."
      : "الطلب ده متاح للإدارة العليا فقط. تقدر تستخدم صلاحيات الإدارة القليلة المسموح بها ليك.",
      allowedMentions: { repliedUser: false } });
    return true;
  }

  const reason = (typeof plan.reason === "string" && plan.reason.trim()) ? plan.reason.trim().slice(0, 500) : "Requested through the AI assistant";
  const target = await resolveMember(message, plan.target);
  const channel = resolveChannel(message, plan.channel);

  try {
    switch (plan.action) {
      case "lock_channel":
      case "unlock_channel": {
        requirePermission(message, PermissionFlagsBits.ManageChannels);
        if (!channel?.permissionOverwrites || !channel.isTextBased()) throw new Error("مش قادر أحدد قناة نصية صالحة. اعمل منشن للقناة أو وضّح اسمها.");
        await channel.permissionOverwrites.edit(message.guild.roles.everyone, {
          SendMessages: plan.action === "lock_channel" ? false : null,
        }, { reason });
        await message.reply({ content: plan.action === "lock_channel" ? `تم قفل <#${channel.id}>.` : `تم فتح <#${channel.id}>.`, allowedMentions: { repliedUser: false } });
        return true;
      }
      case "nickname": {
        requirePermission(message, PermissionFlagsBits.ManageNicknames);
        if (!target) throw new Error("مش قادر أحدد العضو. اعمله منشن أو اكتب اسمه بشكل واضح.");
        if (!plan.value?.trim() || plan.value.trim().length > 32) throw new Error("اكتب الاسم الجديد، ويكون 32 حرف أو أقل.");
        if (!canManageMemberByHierarchy(message.member, target) || target.roles.highest.position >= message.guild.members.me.roles.highest.position) throw new Error("ترتيب الرتب لا يسمح بتغيير اسم العضو ده.");
        await target.setNickname(plan.value.trim(), reason);
        await message.reply({ content: `تم تغيير اسم ${target} إلى **${plan.value.trim()}**.`, allowedMentions: { repliedUser: false } });
        return true;
      }
      case "warn":
      case "unwarn":
      case "clear_warnings":
      case "timeout":
      case "untimeout":
      case "ban": {
        if (!target) throw new Error("مش قادر أحدد العضو. اعمله منشن أو اكتب اسمه بشكل واضح.");
        if (!canManageMemberByHierarchy(message.member, target)) throw new Error("مش مسموح لك تتخذ إجراء على العضو ده بسبب ترتيب الرتب.");
        if (target.roles.highest.position >= message.guild.members.me.roles.highest.position) throw new Error("رتبة العضو أعلى من رتبة البوت أو مساوية لها.");
        if (plan.action === "warn") {
          requirePermission(message, PermissionFlagsBits.ModerateMembers);
          const currentCount = await getWarningCount(message.guild.id, target.id);
          const nextCount = Math.min(9, currentCount + 1);
          const botMember = message.guild.members.me ?? await message.guild.members.fetchMe();
          if (nextCount === 9 && !botMember.permissions.has(PermissionFlagsBits.BanMembers)) {
            throw new Error("البوت محتاج صلاحية Ban Members قبل التحذير التاسع.");
          }
          const count = await addWarning(message.guild.id, target.id, message.author.id, reason);
          const warningAction = getWarningAction(count);
          const language = await getGuildTextLanguage(message.guild.id);
          if (warningAction === "ban") {
            await target.ban({ reason: "Reached nine cumulative warnings within the four-day warning window." });
            await sendModerationNotice(target.user, message.guild, { kind: "ban", reason, count }, language);
            await message.reply({ content: `تم حظر ${target} تلقائيًا بعد وصوله إلى 9 تحذيرات.`, allowedMentions: { repliedUser: false } });
          } else {
            if (warningAction === "timeout") {
              await target.timeout(WARNING_TIMEOUT_MS, `Reached ${count} cumulative warnings`);
            }
            await sendModerationNotice(target.user, message.guild, { kind: "warn", reason, count, timeoutApplied: warningAction === "timeout" }, language);
            await message.reply({ content: warningAction === "timeout"
              ? `تم تحذير ${target} وتطبيق تايم أوت 30 دقيقة. التحذيرات: ${count}/9.`
              : `تم إعطاء ${target} تحذير. عدد التحذيرات: ${count}/9.`, allowedMentions: { repliedUser: false } });
          }
          return true;
        }
        if (plan.action === "unwarn") {
          requirePermission(message, PermissionFlagsBits.ModerateMembers);
          const count = await removeWarning(message.guild.id, target.id);
          await message.reply({ content: count ? `تم إزالة تحذير من ${target}. المتبقي: ${count}/9.` : `مفيش تحذيرات نشطة لـ ${target}.`, allowedMentions: { repliedUser: false } });
          return true;
        }
        if (plan.action === "clear_warnings") {
          requirePermission(message, PermissionFlagsBits.ModerateMembers);
          const count = await getWarningCount(message.guild.id, target.id);
          if (count === 0) {
            await message.reply({ content: `مفيش تحذيرات نشطة لـ ${target}.`, allowedMentions: { repliedUser: false } });
            return true;
          }
          await resetWarnings(message.guild.id, target.id);
          await message.reply({ content: `تم مسح كل التحذيرات النشطة من ${target}. السجل التاريخي محفوظ، ولم يتم حذف أي بيانات تخص أعضاء آخرين.`, allowedMentions: { repliedUser: false } });
          return true;
        }
        if (plan.action === "timeout") {
          requirePermission(message, PermissionFlagsBits.ModerateMembers);
          const minutes = Number(plan.minutes);
          if (!Number.isInteger(minutes) || minutes < 1 || minutes > 40320) throw new Error("حدد مدة تايم أوت من دقيقة إلى 28 يوم.");
          await target.timeout(minutes * 60_000, reason);
          await sendModerationNotice(target.user, message.guild, { kind: "timeout", reason, duration: `${minutes} دقيقة` }, await getGuildTextLanguage(message.guild.id));
          await message.reply({ content: `تم تطبيق تايم أوت على ${target} لمدة ${minutes} دقيقة.`, allowedMentions: { repliedUser: false } });
          return true;
        }
        if (plan.action === "untimeout") {
          requirePermission(message, PermissionFlagsBits.ModerateMembers);
          await target.timeout(null, reason);
          await message.reply({ content: `تم إزالة التايم أوت عن ${target}.`, allowedMentions: { repliedUser: false } });
          return true;
        }
        requirePermission(message, PermissionFlagsBits.BanMembers);
        await target.ban({ reason });
        await sendModerationNotice(target.user, message.guild, { kind: "ban", reason }, await getGuildTextLanguage(message.guild.id));
        await message.reply({ content: `تم حظر ${target.user.tag}.`, allowedMentions: { repliedUser: false } });
        return true;
      }
      case "give_role":
      case "remove_role": {
        requirePermission(message, PermissionFlagsBits.ManageRoles);
        if (!target) throw new Error("مش قادر أحدد العضو. اعمله منشن أو اكتب اسمه بوضوح.");
        if (!canManageMemberByHierarchy(message.member, target) || target.roles.highest.position >= message.guild.members.me.roles.highest.position) throw new Error("ترتيب الرتب لا يسمح بتعديل رتب العضو ده.");
        const role = resolveRole(message, plan.role);
        if (!role || role.id === message.guild.id || role.managed) throw new Error("مش قادر أحدد الرتبة المطلوبة.");
        if (role.position >= message.guild.members.me.roles.highest.position) throw new Error("رتبة البوت لازم تكون أعلى من الرتبة المطلوبة.");
        if (plan.action === "give_role") await target.roles.add(role, reason);
        else await target.roles.remove(role, reason);
        await message.reply({ content: plan.action === "give_role" ? `تم إعطاء ${role} إلى ${target}.` : `تم إزالة ${role} من ${target}.`, allowedMentions: { repliedUser: false } });
        return true;
      }
      case "say": {
        requirePermission(message, PermissionFlagsBits.SendMessages);
        const destination = channel ?? message.channel;
        if (!destination.isTextBased() || !("send" in destination)) throw new Error("حدد قناة نصية لإرسال الرسالة.");
        const content = typeof plan.value === "string" ? plan.value.trim() : "";
        if (!content || content.length > 2000) throw new Error("اكتب الرسالة المطلوبة في حدود 2000 حرف.");
        await destination.send({ content, allowedMentions: { parse: [] } });
        await message.reply({ content: `تم إرسال الرسالة في <#${destination.id}>.`, allowedMentions: { repliedUser: false } });
        return true;
      }
      case "rename_channel": {
        requirePermission(message, PermissionFlagsBits.ManageChannels);
        if (!channel) throw new Error("مش قادر أحدد القناة.");
        if (!plan.value?.trim()) throw new Error("اكتب الاسم الجديد للقناة.");
        await channel.setName(plan.value.trim().toLowerCase().replace(/\s+/g, "-").slice(0, 100), reason);
        await message.reply({ content: `تم تغيير اسم القناة إلى **${channel.name}**.`, allowedMentions: { repliedUser: false } });
        return true;
      }
      case "create_role": {
        requirePermission(message, PermissionFlagsBits.ManageRoles);
        const roleName = typeof plan.role === "string" ? plan.role.trim() : "";
        if (!roleName || roleName.length > 100) throw new Error("اكتب اسم الرتبة الجديدة (من 1 إلى 100 حرف).");
        if (/^(?:everyone|@everyone)$/iu.test(roleName)) throw new Error("لا يمكن إنشاء أو تعديل رتبة everyone.");
        if (resolveRole(message, roleName)) throw new Error("الرول ده موجود بالفعل. لو عايز تعدله استخدم طلب تعديل الرول.");
        const created = await message.guild.roles.create({ name: roleName, permissions: [], mentionable: plan.mentionable === true, hoist: plan.hoist === true, ...(typeof plan.color === "string" && /^#[0-9a-f]{6}$/iu.test(plan.color) ? { color: Number.parseInt(plan.color.slice(1), 16) } : {}), reason });
        await message.reply({ content: `تم إنشاء الرتبة **${created.name}** بدون أي صلاحيات إضافية.`, allowedMentions: { repliedUser: false } });
        return true;
      }
      case "edit_role": {
        requirePermission(message, PermissionFlagsBits.ManageRoles);
        const role = resolveRole(message, plan.role);
        if (!role || role.id === message.guild.id || role.managed) throw new Error("مش قادر أحدد رول قابل للتعديل.");
        const bot = message.guild.members.me;
        if (!bot || role.position >= bot.roles.highest.position || role.position >= message.member.roles.highest.position) throw new Error("ترتيب الرتب لا يسمح بتعديل الرول ده.");
        const changes = {};
        if (typeof plan.value === "string" && plan.value.trim()) {
          if (plan.value.trim().length > 100) throw new Error("اسم الرول لازم يكون 100 حرف أو أقل.");
          changes.name = plan.value.trim();
        }
        if (typeof plan.color === "string") {
          if (!/^#[0-9a-f]{6}$/iu.test(plan.color)) throw new Error("لون الرول لازم يكون بصيغة #RRGGBB.");
          changes.color = Number.parseInt(plan.color.slice(1), 16);
        }
        if (typeof plan.hoist === "boolean") changes.hoist = plan.hoist;
        if (typeof plan.mentionable === "boolean") changes.mentionable = plan.mentionable;
        if (!Object.keys(changes).length) throw new Error("حدد التعديل المطلوب: الاسم أو اللون أو الظهور أو إمكانية المنشن.");
        const updated = await role.edit({ ...changes, reason });
        await message.reply({ content: "تم تعديل الرول **" + updated.name + "**. لم يتم تغيير صلاحياته.", allowedMentions: { repliedUser: false } });
        return true;
      }
      case "create_category": {
        requirePermission(message, PermissionFlagsBits.ManageChannels);
        const categoryName = typeof plan.category === "string" ? plan.category.trim() : "";
        if (!categoryName || categoryName.length > 100) throw new Error("اكتب اسم التصنيف (من 1 إلى 100 حرف).");
        const existing = message.guild.channels.cache.find(item => item.type === ChannelType.GuildCategory && normalize(item.name) === normalize(categoryName));
        if (existing) throw new Error("التصنيف موجود بالفعل.");
        const created = await message.guild.channels.create({ name: categoryName.toLowerCase().replace(/\s+/g, "-"), type: ChannelType.GuildCategory, reason });
        await message.reply({ content: "تم إنشاء التصنيف **" + created.name + "**.", allowedMentions: { repliedUser: false } });
        return true;
      }
      case "set_channel_topic": {
        requirePermission(message, PermissionFlagsBits.ManageChannels);
        if (!channel || !channel.isTextBased() || !("setTopic" in channel)) throw new Error("حدد قناة نصية صالحة.");
        if (typeof plan.topic !== "string" || !plan.topic.trim() || plan.topic.length > 1024) throw new Error("اكتب وصف القناة (من 1 إلى 1024 حرف).");
        await channel.setTopic(plan.topic.trim(), reason);
        await message.reply({ content: "تم تحديث وصف <#" + channel.id + ">.", allowedMentions: { repliedUser: false } });
        return true;
      }
      case "set_auto_role": {
        requirePermission(message, PermissionFlagsBits.ManageRoles);
        const roleName = typeof plan.role === "string" ? plan.role.trim() : "";
        if (!roleName) throw new Error("حدد اسم الرول المطلوب تعيينه كـAuto Role.");
        let role = resolveRole(message, roleName);
        if (!role) {
          if (roleName.length > 100 || /^(?:everyone|@everyone)$/iu.test(roleName)) throw new Error("اسم الرول غير صالح.");
          role = await message.guild.roles.create({ name: roleName, permissions: [], mentionable: false, reason });
        }
        const bot = message.guild.members.me;
        if (!bot?.permissions.has(PermissionFlagsBits.ManageRoles) || role.managed || role.id === message.guild.id || role.position >= bot.roles.highest.position) {
          throw new Error("البوت لا يستطيع تعيين هذا الرول. تأكد أن رتبة البوت أعلى منه وأن لديه Manage Roles.");
        }
        await setAutoRole(message.guild, role);
        await message.reply({ content: "تم تعيين **" + role.name + "** كرتبة تلقائية للأعضاء الجدد دون إضافة صلاحيات.", allowedMentions: { repliedUser: false } });
        return true;
      }
      case "create_channel": {
        requirePermission(message, PermissionFlagsBits.ManageChannels);
        if (!plan.value?.trim()) throw new Error("اكتب اسم القناة المطلوبة.");
        const normalizedChannelName = plan.value.trim().toLowerCase().replace(/\\s+/g, "-").slice(0, 100);
        const type = plan.channel_type === "voice" ? ChannelType.GuildVoice : ChannelType.GuildText;
        const parent = typeof plan.category === "string" && plan.category.trim() ? message.guild.channels.cache.find(item => item.type === ChannelType.GuildCategory && normalize(item.name) === normalize(plan.category)) : null;
        if (plan.category && !parent) throw new Error("مش قادر أحدد التصنيف المطلوب للقناة.");
        const created = await message.guild.channels.create({ name: plan.value.trim().toLowerCase().replace(/\s+/g, "-").slice(0, 100), type, ...(parent ? { parent: parent.id } : {}), ...(typeof plan.topic === "string" && type === ChannelType.GuildText ? { topic: plan.topic.slice(0, 1024) } : {}), reason });
        await message.reply({ content: `تم إنشاء القناة ${created}.`, allowedMentions: { repliedUser: false } });
        return true;
      }
      default:
        return false;
    }
  } catch (error) {
    await message.reply({ content: error instanceof Error ? error.message : "فشل تنفيذ الطلب. تم إيقاف باقي الخطوات.", allowedMentions: { repliedUser: false } });
    return false;
  }
}
