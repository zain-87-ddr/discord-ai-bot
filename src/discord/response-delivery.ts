import { v2Components } from "./ui.js";
import type { ConversationRequest } from "./message-intake.js";

const DISCORD_MESSAGE_LIMIT = 1_900;

function splitMessage(content: string): string[] {
  const lines = content.trim().split(/(?<=\n)/u);
  const chunks: string[] = [];
  let current = "";
  let openFence: string | null = null;

  const pushCurrent = (): void => {
    if (!current.trim()) return;
    const completed = openFence ? `${current.trimEnd()}\n${openFence.slice(0, 3)}` : current.trimEnd();
    chunks.push(completed);
    current = openFence ? `${openFence}\n` : "";
  };

  for (const line of lines) {
    const fenceMatch = line.trim().match(/^(```+|~~~+)(.*)$/u);
    if (current.length + line.length > DISCORD_MESSAGE_LIMIT - (openFence ? 4 : 0)) {
      pushCurrent();
    }

    if (current.length + line.length > DISCORD_MESSAGE_LIMIT) {
      let remaining = line;
      while (remaining.length > DISCORD_MESSAGE_LIMIT - current.length) {
        const available = DISCORD_MESSAGE_LIMIT - current.length;
        current += remaining.slice(0, available);
        remaining = remaining.slice(available);
        pushCurrent();
      }
      current += remaining;
    } else {
      current += line;
    }

    if (fenceMatch) {
      if (openFence) openFence = null;
      else openFence = fenceMatch[1] + fenceMatch[2];
    }
  }

  if (current.trim()) {
    if (openFence) current = `${current.trimEnd()}\n${openFence.slice(0, 3)}`;
    chunks.push(current.trimEnd());
  }
  return chunks;
}

export async function deliverConversationResponse(
  request: ConversationRequest,
  response: string,
): Promise<void> {
  const chunks = splitMessage(response);
  if (chunks.length === 0) return;

  if (request.destination === "dm") {
    try {
      for (const chunk of chunks) {
        await request.sourceMessage.author.send({ ...v2Components(chunk), allowedMentions: { parse: [] } });
      }
      return;
    } catch {
      await request.sourceMessage.reply({
        ...v2Components("مش قادر أبعتلك رسالة خاصة. فعّل استقبال الرسائل الخاصة من أعضاء السيرفر وجرب تاني."),
        allowedMentions: { repliedUser: false },
      });
      return;
    }
  }

  for (const chunk of chunks) {
    await request.sourceMessage.reply({
      ...v2Components(chunk),
      allowedMentions: { repliedUser: false },
    });
  }
}
