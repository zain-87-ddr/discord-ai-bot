import { MessageFlags, SlashCommandBuilder } from "discord.js";
import type { ChatInputCommandInteraction } from "discord.js";

export const pingCommand = new SlashCommandBuilder()
  .setName("ping")
  .setDescription("Check the bot's response latency.");

export async function handlePingInteraction(
  interaction: ChatInputCommandInteraction,
): Promise<boolean> {
  if (interaction.commandName !== "ping") {
    return false;
  }

  const startedAt = Date.now();
  await interaction.reply({
    content: "بقيّس سرعة الاستجابة...",
    flags: MessageFlags.Ephemeral,
  });

  const roundTrip = Date.now() - startedAt;
  const gatewayLatency = Math.round(interaction.client.ws.ping);

  await interaction.editReply(
    [
      "**Pong!**",
      `زمن استجابة Discord: **${roundTrip}ms**`,
      `زمن اتصال البوت: **${gatewayLatency}ms**`,
    ].join("\n"),
  );

  return true;
}
