import { Events, PermissionFlagsBits, type Client, type TextBasedChannel } from "discord.js";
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

function canSend(channel: TextBasedChannel): boolean {
  return "guild" in channel && Boolean(channel.guild.members.me?.permissionsIn(channel).has(PermissionFlagsBits.SendMessages));
}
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
        if (state.nextReminder > now) return;
        const config = await getQuietChatConfig(guildId);
        if (!config.enabled) return;
        const guild = client.guilds.cache.get(guildId);
        if (!guild) return;
        const channel = await guild.channels.fetch(state.channelId).catch(() => null);
        if (!channel?.isTextBased() || !("send" in channel) || !canSend(channel)) return;
        const content = reminders[state.nextReminder % reminders.length] ?? reminders[0];
        await channel.send({ content, allowedMentions: { parse: [] } });
        state.lastReminderAt = now;
        state.nextReminder += 1;
      })().catch(error => console.error("Quiet-chat reminder failed:", error));
    }
  }, CHECK_EVERY_MS);
  timer.unref?.();
}
