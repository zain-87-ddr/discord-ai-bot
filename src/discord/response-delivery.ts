import type { ConversationRequest } from "./message-intake.js";

const DISCORD_MESSAGE_LIMIT = 1_900;

function splitMessage(content: string): string[] {
  const chunks: string[] = [];
  let remaining = content.trim();

  while (remaining.length > DISCORD_MESSAGE_LIMIT) {
    let splitAt = remaining.lastIndexOf("\n", DISCORD_MESSAGE_LIMIT);

    if (splitAt < DISCORD_MESSAGE_LIMIT / 2) {
      splitAt = remaining.lastIndexOf(" ", DISCORD_MESSAGE_LIMIT);
    }

    if (splitAt < DISCORD_MESSAGE_LIMIT / 2) {
      splitAt = DISCORD_MESSAGE_LIMIT;
    }

    chunks.push(remaining.slice(0, splitAt).trim());
    remaining = remaining.slice(splitAt).trim();
  }

  if (remaining) {
    chunks.push(remaining);
  }

  return chunks;
}

export async function deliverConversationResponse(
  request: ConversationRequest,
  response: string,
): Promise<void> {
  const chunks = splitMessage(response);

  if (chunks.length === 0) {
    return;
  }

  if (request.destination === "dm") {
    try {
      for (const chunk of chunks) {
        await request.sourceMessage.author.send(chunk);
      }
      return;
    } catch {
      await request.sourceMessage.reply({
        content:
          "مش قادر أبعتلك رسالة خاصة. فعّل استقبال الرسائل الخاصة من أعضاء السيرفر وجرب تاني.",
        allowedMentions: { repliedUser: false },
      });
      return;
    }
  }

  await request.sourceMessage.reply({
    content: chunks[0]!,
    allowedMentions: { repliedUser: false },
  });

  for (const chunk of chunks.slice(1)) {
    await request.sourceMessage.channel.send(chunk);
  }
}
