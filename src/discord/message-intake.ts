import type { Message } from "discord.js";

export type ConversationRequest = {
  sourceMessage: Message;
  prompt: string;
  destination: "channel" | "dm";
  repliedToBotMessage: Message | null;
};

export async function getConversationRequest(
  message: Message,
  botUserId: string,
): Promise<ConversationRequest | null> {
  if (message.author.bot) return null;

  const isDirectMessage = !message.guildId && message.channel.isDMBased();
  if (!message.guildId && !isDirectMessage) return null;

  const wasMentioned = isDirectMessage || message.mentions.users.has(botUserId);
  let repliedToBotMessage: Message | null = null;

  if (message.reference?.messageId) {
    try {
      const referencedMessage = await message.fetchReference();

      if (referencedMessage.author.id === botUserId) {
        repliedToBotMessage = referencedMessage;
      }
    } catch {
      // A deleted or inaccessible referenced message is not a valid bot reply.
    }
  }

  if (!wasMentioned && !repliedToBotMessage) {
    return null;
  }

  const requestsDm = /\s+dm\s*$/i.test(message.content);
  const prompt = message.content
    .replace(new RegExp(`<@!?${botUserId}>`, "g"), " ")
    .replace(/\s+dm\s*$/i, "")
    .trim();

  const hasImageAttachment = [...(message.attachments?.values?.() ?? [])].some((attachment) => {
    const contentType = attachment.contentType?.toLowerCase() ?? "";
    const name = attachment.name?.toLowerCase() ?? "";
    let urlPath = "";
    try {
      urlPath = new URL(attachment.url).pathname.toLowerCase();
    } catch {
      // Discord normally supplies an absolute attachment URL.
    }
    return contentType.startsWith("image/") ||
      /\\.(png|jpe?g|webp|gif|avif)$/u.test(name) ||
      /\\.(png|jpe?g|webp|gif|avif)$/u.test(urlPath);
  });

  if (!prompt && !hasImageAttachment) {
    return null;
  }

  return {
    sourceMessage: message,
    prompt: prompt || "Describe the attached image and answer based on what is visible.",
    destination: requestsDm ? "dm" : "channel",
    repliedToBotMessage,
  };
}
