import {
  ActionRowBuilder,
  EmbedBuilder,
  ButtonBuilder,
  ButtonStyle,
  ChannelType,
  PermissionFlagsBits,
} from "discord.js";
import type { ButtonInteraction, Message } from "discord.js";
import { randomUUID } from "node:crypto";
import type { AIProvider, ServerPlan } from "../ai/provider.js";
import { setAutoRole } from "../autorole/autorole.ts";
import { resolveAdminTier } from "../permissions/role-access.ts";
import type { RoleConfigStore } from "../storage/role-config-store.ts";

type PendingPlan = { ownerId: string; guildId: string; plan: ServerPlan; expiresAt: number };
const pendingPlans = new Map<string, PendingPlan>();

export function isServerManagementRequest(prompt: string): boolean {
  const text = prompt.normalize("NFKC").toLocaleLowerCase()
    .replace(/[ًٌٍَُِّْـ]/gu, "")
    .replace(/[أإآ]/gu, "ا")
    .replace(/\s+/gu, " ")
    .trim();

  const setupIntent = /(?:جهز|تجهز|جهزلي|جهزوا|نظم|رتب|اعمل|اعملي|تعمل|تعملي|عايزك|محتاجك|ابني|انشئ|ضيف|اضف|ظبط|configure|organize|setup|set up|build|create|make)/iu.test(text);
  const serverTarget = /(?:السيرفر|سيرفر|server)/iu.test(text);
  const serverComponents = /(?:رولات|رول|رتب|رتبة|قنوات|قناة|رومات|روم|تشانلات|channels?|roles?|categories?|اوتو رول|autorole|تصنيفات)/iu.test(text);

  // A full server setup can be phrased conversationally and may list several
  // requested features without using a fixed "setup server" command.
  if (serverTarget && (setupIntent || serverComponents)) return true;
  return setupIntent && serverComponents;
}


export function isServerRulesRequest(prompt: string): boolean {
  const text = prompt.normalize("NFKC").toLocaleLowerCase()
    .replace(/[ًٌٍَُِّْـ]/gu, "")
    .replace(/[أإآ]/gu, "ا")
    .replace(/\s+/gu, " ")
    .trim();
  const rules = /(?:قوانين|قانون|rules?|guidelines|server rules)/iu.test(text);
  const publish = /(?:ابعت|ابعث|انشر|نزل|حط|اكتب|جهز|اعمل|اعملي|post|send|publish|write|create)/iu.test(text);
  return rules && publish;
}

export async function publishServerRules(message: Message): Promise<void> {
  if (!message.guild || !message.channel.isTextBased() || !("send" in message.channel)) {
    throw new Error("لازم يكون الطلب داخل قناة نصية في السيرفر.");
  }
  const embed = new EmbedBuilder()
    .setColor(0x5865F2)
    .setTitle("قوانين السيرفر | Server Rules")
    .setDescription("وجودك في السيرفر يعني موافقتك على القواعد التالية.\nBy staying in this server, you agree to follow these rules.")
    .addFields(
      { name: "1. الاحترام | Respect", value: "احترم الجميع، وممنوع الإهانة أو التنمر أو التحرش.\nTreat everyone respectfully. No harassment, bullying, or insults." },
      { name: "2. ممنوع السبام | No Spam", value: "ممنوع تكرار الرسائل أو إغراق الشات أو المنشنات المزعجة.\nNo flooding, repeated messages, or disruptive mentions." },
      { name: "3. المحتوى المناسب | Appropriate Content", value: "ممنوع المحتوى الصادم أو غير القانوني أو غير المناسب لقواعد المنصة.\nNo shocking, illegal, or platform-prohibited content." },
      { name: "4. الخصوصية | Privacy", value: "ممنوع نشر بياناتك أو بيانات أي شخص الخاصة دون إذن.\nNever share private information without consent." },
      { name: "5. القنوات الصحيحة | Use the Right Channels", value: "استخدم كل قناة في موضوعها واتبع تعليمات الإدارة.\nKeep messages in the correct channels and follow staff instructions." },
      { name: "6. ممنوع الاحتيال والروابط الضارة | No Scams", value: "ممنوع النصب أو انتحال الشخصية أو نشر روابط وملفات ضارة.\nNo scams, impersonation, or malicious links/files." },
      { name: "7. ممنوع استغلال الثغرات | No Exploits", value: "ممنوع استغلال البوتات أو الثغرات أو تعطيل السيرفر.\nDo not exploit bots, vulnerabilities, or disrupt the server." },
      { name: "8. قرارات الإدارة | Staff Decisions", value: "التزم بتوجيهات الإدارة، ويمكنك الاعتراض بأدب عبر القنوات المخصصة.\nFollow staff directions; appeal respectfully through the proper channels." },
    )
    .addFields({
      name: "العقوبات | Penalties",
      value: "• مخالفة بسيطة: تنبيه، ثم تحذير عند التكرار.\n• مخالفة متوسطة: تحذير أو كتم مؤقت حسب الحالة.\n• مخالفة شديدة: كتم طويل أو حظر مؤقت.\n• مخالفة خطيرة أو متكررة: حظر نهائي.\n\n• Minor: reminder, then warning if repeated.\n• Moderate: warning or temporary timeout.\n• Severe: longer timeout or temporary ban.\n• Serious or repeated: permanent ban.\n\nتُحدد العقوبة حسب شدة المخالفة وسياقها وتكرارها، ويحق للإدارة تجاوز التدرج عند وجود خطر واضح.\nPenalties depend on severity, context, and repetition. Staff may skip steps when there is a clear risk.",
    })
    .setFooter({ text: "Be respectful. Keep the community safe." });
  await message.channel.send({ embeds: [embed], allowedMentions: { parse: [] } });
}

function validatePlan(value: ServerPlan): ServerPlan {
  if (!value || typeof value !== "object" || typeof value.summary !== "string" ||
      !Array.isArray(value.roles) || !Array.isArray(value.categories)) {
    throw new Error("The AI returned an invalid server plan.");
  }
  if (value.roles.length > 20 || value.categories.length > 12 ||
      value.categories.reduce((sum, category) => sum + (Array.isArray(category.channels) ? category.channels.length : 99), 0) > 60) {
    throw new Error("The proposed server plan is larger than the allowed limits.");
  }
  const cleanName = (name: unknown): string => {
    if (typeof name !== "string") throw new Error("A resource name is missing.");
    const clean = name.trim().toLowerCase()
      .replace(/[^\p{L}\p{N} _-]/gu, "")
      .replace(/\s+/g, "-")
      .replace(/-+/g, "-")
      .slice(0, 90);
    if (!clean) throw new Error("A resource name is invalid.");
    return clean;
  };
  const roles = value.roles.map((role) => ({
    name: cleanName(role?.name),
    ...(typeof role?.color === "string" && /^#[0-9a-f]{6}$/i.test(role.color) ? { color: role.color } : {}),
  }));
  const roleNames = new Set(roles.map((role) => role.name.toLowerCase()));
  if (new Set(roles.map((role) => role.name.toLowerCase())).size !== roles.length) throw new Error("The plan contains duplicate role names.");
  if (new Set(value.categories.map((category) => String(category?.name ?? "").trim().toLowerCase())).size !== value.categories.length) throw new Error("The plan contains duplicate category names.");
  const categories = value.categories.map((category) => {
    if (!Array.isArray(category?.channels)) throw new Error("A category has invalid channels.");
    return {
      name: cleanName(category.name),
      channels: category.channels.map((channel) => {
        if (channel.type !== "text" && channel.type !== "voice") throw new Error("An unsupported channel type was proposed.");
        const visibleTo = Array.isArray(channel.visibleTo)
          ? channel.visibleTo.map((name) => cleanName(name))
          : [];
        if (visibleTo.some((name) => !roleNames.has(name.toLowerCase()))) {
          throw new Error("A channel refers to a role that is not included in the plan.");
        }
        return {
          name: cleanName(channel.name),
          type: channel.type,
          ...(typeof channel.topic === "string" ? { topic: channel.topic.slice(0, 1024) } : {}),
          ...(visibleTo.length ? { visibleTo } : {}),
        };
      }),
    };
  });
  return { summary: value.summary.slice(0, 300), roles, categories, ...(typeof value.autoRole === "string" && value.autoRole.trim() ? { autoRole: cleanName(value.autoRole) } : {}) };
}

function planText(plan: ServerPlan): string {
  const lines = ["**خطة تجهيز السيرفر**", plan.summary, "", "**الرولات:**",
    ...(plan.roles.length ? plan.roles.map((role) => `• ${role.name}`) : ["• مفيش رولات جديدة"]),
    "", "**القنوات:**"];
  if (plan.autoRole) lines.push("", `**الرتبة التلقائية للأعضاء الجدد:** ${plan.autoRole}`);
  for (const category of plan.categories) {
    lines.push(`**${category.name}**`);
    for (const channel of category.channels) {
      const access = channel.visibleTo?.length ? ` — ظاهرة لـ: ${channel.visibleTo.join("، ")}` : " — ظاهرة لكل الأعضاء";
      lines.push(`• ${channel.type === "voice" ? "🔊" : "#"} ${channel.name}${access}`);
    }
  }
  return lines.join("\n").slice(0, 1800);
}

export async function createServerPlanPreview(message: Message, provider: AIProvider, prompt: string): Promise<void> {
  if (!message.guild) return;
  if (!provider.generateServerPlan) throw new Error("The configured AI provider does not support server planning.");
  const proposed = validatePlan(await provider.generateServerPlan(prompt));
  // Never create duplicate roles, categories or channels when the same setup request is repeated.
  const [existingRoles, existingChannels] = await Promise.all([
    message.guild.roles.fetch(),
    message.guild.channels.fetch(),
  ]);
  const roleNames = new Set(existingRoles.map((role) => role.name.trim().toLowerCase()));
  const channelNames = new Set(existingChannels.filter(Boolean).map((channel) => channel!.name.trim().toLowerCase()));
  const skipped: string[] = [];
  const roles = proposed.roles.filter((role) => {
    if (roleNames.has(role.name.trim().toLowerCase())) { skipped.push(`رول ${role.name}`); return false; }
    return true;
  });
  const categories = proposed.categories
    .map((category) => ({
      ...category,
      channels: category.channels.filter((channel) => {
        const key = channel.name.trim().toLowerCase();
        if (channelNames.has(key)) { skipped.push(`قناة ${channel.name}`); return false; }
        channelNames.add(key);
        return true;
      }),
    }));
  const plan = { ...proposed, roles, categories, summary: proposed.summary };
  const total = plan.roles.length + plan.categories.reduce((sum, category) => sum + category.channels.length + (channelNames.has(category.name.trim().toLowerCase()) ? 0 : 1), 0);
  if (total === 0) {
    const note = skipped.length ? ` العناصر دي موجودة بالفعل ومش هتتكرر: ${skipped.join("، ")}.` : "";
    await message.reply({ content: (plan.summary || "مفيش عناصر جديدة محتاجة إنشاء.") + note, allowedMentions: { repliedUser: false } });
    return;
  }
  const id = randomUUID();
  pendingPlans.set(id, {
    ownerId: message.author.id,
    guildId: message.guild.id,
    plan,
    expiresAt: Date.now() + 5 * 60_000,
  });
  while (pendingPlans.size > 100) {
    const oldest = pendingPlans.keys().next().value;
    if (oldest) pendingPlans.delete(oldest);
    else break;
  }
  const row = new ActionRowBuilder<ButtonBuilder>().addComponents(
    new ButtonBuilder().setCustomId(`server-plan:confirm:${id}`).setLabel("موافقة وتنفيذ").setStyle(ButtonStyle.Success),
    new ButtonBuilder().setCustomId(`server-plan:cancel:${id}`).setLabel("إلغاء").setStyle(ButtonStyle.Secondary),
  );
  await message.reply({
    content: `${planText(plan)}\n\nراجع الخطة. التنفيذ لن يبدأ إلا بعد ضغطك على **موافقة وتنفيذ**. صلاحيات إنشاء الرولات والقنوات مطلوبة من البوت.`,
    components: [row],
    allowedMentions: { repliedUser: false },
  });
}

export async function handleServerPlanInteraction(interaction: ButtonInteraction, roleConfigStore: RoleConfigStore): Promise<boolean> {
  if (!interaction.customId.startsWith("server-plan:")) return false;
  const [, action, id] = interaction.customId.split(":");
  const pending = pendingPlans.get(id ?? "");
  if (!pending || pending.expiresAt < Date.now()) {
    if (id) pendingPlans.delete(id);
    await interaction.update({ content: "انتهت صلاحية الخطة. ابعت طلبك للبوت من جديد.", components: [] });
    return true;
  }
  if (interaction.user.id !== pending.ownerId) {
    await interaction.reply({ content: "صاحب الطلب فقط يقدر يوافق على التنفيذ أو يلغيه.", ephemeral: true });
    return true;
  }
  const requestingMember = interaction.guild ? await interaction.guild.members.fetch(interaction.user.id).catch(() => null) : null;
  if (!interaction.guild || interaction.guild.id !== pending.guildId ||
      !requestingMember || resolveAdminTier(requestingMember, roleConfigStore) !== "upper" ||
      !interaction.memberPermissions?.has(PermissionFlagsBits.ManageRoles) ||
      !interaction.memberPermissions?.has(PermissionFlagsBits.ManageChannels)) {
    await interaction.reply({ content: "تنفيذ تغييرات السيرفر متاح لمدير السيرفر فقط.", ephemeral: true });
    return true;
  }
  if (action === "cancel") {
    pendingPlans.delete(id!);
    await interaction.update({ content: "تم إلغاء الخطة. مفيش أي تغييرات اتعملت.", components: [] });
    return true;
  }
  if (action !== "confirm") return false;

  await interaction.deferUpdate();
  const guild = interaction.guild;
  const botMember = guild.members.me;
  if (!botMember?.permissions.has(PermissionFlagsBits.ManageRoles) ||
      !botMember.permissions.has(PermissionFlagsBits.ManageChannels)) {
    pendingPlans.delete(id!);
    await interaction.editReply({ content: "البوت محتاج صلاحية Manage Roles وManage Channels عشان ينفّذ الخطة.", components: [] });
    return true;
  }

  try {
    const createdRoles = new Map<string, string>();
    for (const existingRole of (await guild.roles.fetch()).values()) createdRoles.set(existingRole.name.toLowerCase(), existingRole.id);
    for (const role of pending.plan.roles) {
      const created = await guild.roles.create({
        name: role.name,
        ...(role.color ? { color: Number.parseInt(role.color.slice(1), 16) } : {}),
        permissions: [],
        mentionable: false,
        reason: `AI server setup requested by ${interaction.user.tag}`,
      });
      createdRoles.set(role.name.toLowerCase(), created.id);
    }

    if (pending.plan.autoRole) {
      let autoRole = guild.roles.cache.find((role) => role.name.toLowerCase() === pending.plan.autoRole!.toLowerCase());
      if (!autoRole) {
        autoRole = await guild.roles.create({
          name: pending.plan.autoRole,
          permissions: [],
          mentionable: false,
          reason: `AI server setup requested by ${interaction.user.tag}`,
        });
        createdRoles.set(autoRole.name.toLowerCase(), autoRole.id);
      }
      await setAutoRole(guild, autoRole);
    }

    let createdCategories = 0;
    let createdChannels = 0;
    for (const category of pending.plan.categories) {
      let parent = guild.channels.cache.find((channel) => channel.type === ChannelType.GuildCategory && channel.name.toLowerCase() === category.name.toLowerCase());
      if (!parent) {
        parent = await guild.channels.create({
          name: category.name,
          type: ChannelType.GuildCategory,
          reason: `AI server setup requested by ${interaction.user.tag}`,
        });
        createdCategories += 1;
      }
      for (const channel of category.channels) {
        const permissionOverwrites = channel.visibleTo?.length ? [
          { id: guild.roles.everyone.id, deny: [PermissionFlagsBits.ViewChannel] },
          ...channel.visibleTo.map((name) => {
            const roleId = createdRoles.get(name.toLowerCase());
            if (!roleId) throw new Error(`Role ${name} was not created.`);
            return {
              id: roleId,
              allow: channel.type === "voice"
                ? [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.Connect, PermissionFlagsBits.Speak]
                : [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.ReadMessageHistory],
            };
          }),
        ] : undefined;
        await guild.channels.create({
          name: channel.name,
          type: channel.type === "voice" ? ChannelType.GuildVoice : ChannelType.GuildText,
          parent: parent.id,
          ...(channel.type === "text" && channel.topic ? { topic: channel.topic } : {}),
          ...(permissionOverwrites ? { permissionOverwrites } : {}),
          reason: `AI server setup requested by ${interaction.user.tag}`,
        });
        createdChannels += 1;
      }
    }
    pendingPlans.delete(id!);
    await interaction.editReply({
      content: `تم التنفيذ والتحقق من العناصر التي أنشأها Discord: ${pending.plan.roles.length} رول مخطط، ${createdCategories} تصنيف جديد، و${createdChannels} قناة جديدة. تم استخدام التصنيفات والرولات الموجودة بدل تكرارها.`,
      components: [],
    });
  } catch (error) {
    pendingPlans.delete(id!);
    const detail = error instanceof Error ? error.message.slice(0, 500) : "Unknown error";
    const remainingRoles = pending.plan.roles.filter((role) => !guild.roles.cache.some((item) => item.name.toLowerCase() === role.name.toLowerCase())).length;
    const remainingCategories = pending.plan.categories.filter((category) => !guild.channels.cache.some((item) => item.type === ChannelType.GuildCategory && item.name.toLowerCase() === category.name.toLowerCase())).length;
    await interaction.editReply({
      content: `التنفيذ توقف عند خطأ: ${detail}\nتم تنفيذ جزء من الخطة بالفعل. المتبقي حاليًا: ${remainingRoles} رولات و${remainingCategories} تصنيفات غير موجودة. تقدر تطلب استكمال الخطة بعد مراجعة السيرفر.`,
      components: [],
    });
  }
  return true;
}
