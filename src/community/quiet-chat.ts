import { Events, PermissionFlagsBits, type Client } from "discord.js";
import { getQuietChatConfig } from "./quiet-chat-store.js";

const QUIET_AFTER_MS = 45 * 60_000;
const COOLDOWN_MS = 6 * 60 * 60_000;
const CHECK_EVERY_MS = 60_000;
const reminders = [
  "صلّوا على النبي ﷺ",
  "أستغفر الله العظيم وأتوب إليه.",
  "سبحان الله وبحمده، سبحان الله العظيم.",
  "لا إله إلا الله وحده لا شريك له.",
  "اللهم صلِّ وسلم على نبينا محمد ﷺ",
];
type Activity = { lastMessageAt: number; channelId: string; lastReminderAt: number; nextReminder: number };
const activity = new Map<string, Activity>();

export function registerQuietChat(client: Client): void {
  client.on(Events.MessageCreate, message => {
    if (!message.guild || message.author.bot) return;
    const previous = activity.get(message.guild.id);
    activity.set(message.guild.id, {
      lastMessageAt: Date.now(),
      channelId: message.channelId,
      lastReminderAt: previous?.lastReminderAt ?? 0,
      nextReminder: previous?.nextReminder ?? 0,
    });
  });

  const timer = setInterval(() => {
    const now = Date.now();
    for (const [guildId, state] of activity) {
      void (async () => {
        if (now - state.lastMessageAt < QUIET_AFTER_MS || now - state.lastReminderAt < COOLDOWN_MS) return;
        const config = await getQuietChatConfig(guildId);
        if (!config.enabled) return;
        const guild = client.guilds.cache.get(guildId);
        if (!guild) return;
        const channel = await guild.channels.fetch(state.channelId).catch(() => null);
        if (!channel?.isTextBased() || !("send" in channel)) return;
        const botMember = guild.members.me ?? await guild.members.fetchMe();
        if (!botMember.permissionsIn(channel).has(PermissionFlagsBits.SendMessages)) return;
        const index = state.nextReminder % reminders.length;
        const content = reminders[index] ?? reminders[0];
        const previousReminderAt = state.lastReminderAt;
        state.lastReminderAt = now;
        state.nextReminder += 1;
        try {
          await channel.send({ content, allowedMentions: { parse: [] } });
        } catch (error) {
          state.lastReminderAt = previousReminderAt;
          state.nextReminder = Math.max(0, state.nextReminder - 1);
          throw error;
        }
      })().catch(error => console.error("Quiet-chat reminder failed:", error));
    }
  }, CHECK_EVERY_MS);
  timer.unref?.();
}
