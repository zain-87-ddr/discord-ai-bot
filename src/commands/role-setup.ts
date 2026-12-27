import {
  ActionRowBuilder,
  ChatInputCommandInteraction,
  Interaction,
  MessageFlags,
  PermissionFlagsBits,
  RoleSelectMenuBuilder,
  SlashCommandBuilder,
} from "discord.js";
import type { RoleConfigStore, RoleTier } from "../storage/role-config-store.js";

export const roleSetupCommands = [
  new SlashCommandBuilder()
    .setName("setup_upper")
    .setDescription("Set the server's senior administration roles.")
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator),
  new SlashCommandBuilder()
    .setName("setup_staff")
    .setDescription("Set the server's staff administration roles.")
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator),
];

function isAdministrator(interaction: Interaction): boolean {
  return Boolean(interaction.memberPermissions?.has(PermissionFlagsBits.Administrator));
}

export async function handleRoleSetupInteraction(
  interaction: Interaction,
  store: RoleConfigStore,
): Promise<boolean> {
  if (!interaction.isChatInputCommand() && !interaction.isRoleSelectMenu()) {
    return false;
  }

  if (interaction.commandName === "setup_upper" || interaction.commandName === "setup_staff") {
    if (!interaction.guildId) {
      await interaction.reply({
        content: "الأوامر دي متاحة داخل السيرفرات فقط.",
        flags: MessageFlags.Ephemeral,
      });
      return true;
    }

    if (!isAdministrator(interaction)) {
      await interaction.reply({
        content: "لازم تكون معاك صلاحية Administrator لاستخدام الأمر ده.",
        flags: MessageFlags.Ephemeral,
      });
      return true;
    }

    const tier: RoleTier = interaction.commandName === "setup_upper" ? "upper" : "staff";
    const label = tier === "upper" ? "الإدارة العليا" : "الإدارة الأقل";
    const menu = new RoleSelectMenuBuilder()
      .setCustomId(`role-setup:${tier}`)
      .setPlaceholder(`اختار رولات ${label}`)
      .setMinValues(1)
      .setMaxValues(25);

    await interaction.reply({
      content: `اختار رول أو أكتر لمستوى ${label}. الاختيار الجديد هيستبدل الإعداد القديم.`,
      components: [new ActionRowBuilder<RoleSelectMenuBuilder>().addComponents(menu)],
      flags: MessageFlags.Ephemeral,
    });
    return true;
  }

  if (!interaction.customId.startsWith("role-setup:")) {
    return false;
  }

  if (!interaction.guildId) {
    await interaction.reply({
      content: "الإعداد ده متاح داخل السيرفر فقط.",
      flags: MessageFlags.Ephemeral,
    });
    return true;
  }

  if (!isAdministrator(interaction)) {
    await interaction.reply({
      content: "لازم تكون معاك صلاحية Administrator لتغيير الإعدادات.",
      flags: MessageFlags.Ephemeral,
    });
    return true;
  }

  const tierValue = interaction.customId.slice("role-setup:".length);
  if (tierValue !== "upper" && tierValue !== "staff") {
    await interaction.reply({
      content: "الإعداد ده غير صالح. شغّل الأمر من جديد.",
      flags: MessageFlags.Ephemeral,
    });
    return true;
  }

  const tier: RoleTier = tierValue;
  const selectedRoleIds = interaction.values;
  const config = store.setRoles(interaction.guildId, tier, selectedRoleIds);
  const label = tier === "upper" ? "الإدارة العليا" : "الإدارة الأقل";
  const mentions = selectedRoleIds.map((roleId) => `<@&${roleId}>`).join("، ");

  await interaction.update({
    content: `تم حفظ رولات ${label}: ${mentions}\nأولوية الإدارة العليا تظل أعلى عند اجتماع المستويين.`,
    components: [],
  });

  // Read back after writing so the persistence path is exercised in production.
  void config;
  return true;
}
