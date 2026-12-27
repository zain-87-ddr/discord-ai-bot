import {
  ActionRowBuilder,
  ChannelType,
  ModalBuilder,
  PermissionFlagsBits,
  SlashCommandBuilder,
  TextInputBuilder,
  type GuildBasedChannel,
  TextInputStyle,
} from "discord.js";

import type { BotCommand } from "../types/command.js";
import { getGuildLanguageOrDefault, setWelcomeSystemConfig } from "../settings/guild-settings.ts";

const MODAL_PREFIX = "welcome_system_setup:";
const DEFAULT_TEMPLATE = "Welcome to server {user} :pink_heart~1:\nRead the rules {rules}";

export const welcomeSystemCommand: BotCommand = {
  data: new SlashCommandBuilder()
    .setName("welcome_seystm")
    .setDescription("Configure a plain-text welcome message for new members.")
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    .addChannelOption((option) =>
      option
        .setName("rules_channel")
        .setDescription("The channel members should read the rules in.")
        .addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement)
        .setRequired(true),
    )
    .addChannelOption((option) =>
      option
        .setName("welcome_channel")
        .setDescription("Where welcome messages will be posted. Defaults to this channel.")
        .addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement)
        .setRequired(false),
    ) as SlashCommandBuilder,

  async execute(interaction) {
    if (!interaction.guild) {
      await interaction.reply({ content: "This command can only be used inside a server.", ephemeral: true });
      return;
    }

    const language = await getGuildLanguageOrDefault(interaction.guild.id);
    if (!interaction.memberPermissions?.has(PermissionFlagsBits.Administrator)) {
      await interaction.reply({
        content: language === "ar" ? "❌ الأمر ده متاح لمديري السيرفر فقط." : "❌ Only server administrators can use this command.",
        ephemeral: true,
      });
      return;
    }

    const selectedWelcomeChannel = interaction.options.getChannel("welcome_channel") as GuildBasedChannel | null;
    const welcomeChannel = selectedWelcomeChannel ?? interaction.channel as GuildBasedChannel | null;
    const rulesChannel = interaction.options.getChannel("rules_channel") as GuildBasedChannel | null;

    if (!welcomeChannel || !welcomeChannel.isTextBased() || !welcomeChannel.isSendable() || !rulesChannel || !rulesChannel.isTextBased()) {
      await interaction.reply({
        content: language === "ar" ? "❌ اختار قنوات نصية صالحة للترحيب والقوانين." : "❌ Select valid text channels for welcome and rules.",
        ephemeral: true,
      });
      return;
    }

    const modal = new ModalBuilder()
      .setCustomId(MODAL_PREFIX + welcomeChannel.id + ":" + rulesChannel.id)
      .setTitle("Customize welcome message");

    const messageInput = new TextInputBuilder()
      .setCustomId("welcome_message_template")
      .setLabel("Your welcome message")
      .setStyle(TextInputStyle.Paragraph)
      .setMinLength(1)
      .setMaxLength(1500)
      .setRequired(true)
      .setValue(DEFAULT_TEMPLATE)
      .setPlaceholder("Use {user} for the member and {rules} for the rules channel.");

    modal.addComponents(new ActionRowBuilder<TextInputBuilder>().addComponents(messageInput));
    await interaction.showModal(modal);
  },
};

export async function handleWelcomeSystemInteraction(interaction: any): Promise<boolean> {
  if (!interaction.isModalSubmit?.() || !interaction.customId?.startsWith(MODAL_PREFIX)) return false;

  if (!interaction.guild || !interaction.memberPermissions?.has(PermissionFlagsBits.Administrator)) {
    await interaction.reply({ content: "❌ Only server administrators can configure the welcome system.", ephemeral: true });
    return true;
  }

  const ids = interaction.customId.slice(MODAL_PREFIX.length).split(":");
  const welcomeChannelId = ids[0];
  const rulesChannelId = ids[1];
  const template = interaction.fields.getTextInputValue("welcome_message_template").trim();

  if (!welcomeChannelId || !rulesChannelId || !template) {
    await interaction.reply({ content: "❌ Missing welcome configuration.", ephemeral: true });
    return true;
  }

  try {
    const [welcomeChannel, rulesChannel] = await Promise.all([
      interaction.guild.channels.fetch(welcomeChannelId),
      interaction.guild.channels.fetch(rulesChannelId),
    ]);
    const botMember = interaction.guild.members.me;
    if (!welcomeChannel?.isTextBased() || !welcomeChannel.isSendable() || !rulesChannel?.isTextBased() ||
        !botMember?.permissionsIn(welcomeChannel).has(PermissionFlagsBits.SendMessages)) {
      await interaction.reply({
        content: "❌ The selected channels are invalid or the bot cannot send messages in the welcome channel.",
        ephemeral: true,
      });
      return true;
    }

    await setWelcomeSystemConfig(interaction.guild.id, welcomeChannelId, rulesChannelId, template);
    await interaction.reply({
      content: "✅ Welcome system configured.\nWelcome channel: <#" + welcomeChannelId + ">\nRules channel: <#" + rulesChannelId + ">\n\n" +
        "Available placeholders: `{user}`, `{username}`, `{server}`, `{member_count}`, `{rules}`. " +
        "The custom emoji token `:pink_heart~1:` is supported when that emoji exists in this server.\n" +
        "Messages are sent as plain text without embeds.",
      ephemeral: true,
    });
  } catch (error) {
    console.error("Failed to save welcome system configuration:", error);
    await interaction.reply({ content: "❌ Could not save the welcome system settings.", ephemeral: true });
  }

  return true;
}
