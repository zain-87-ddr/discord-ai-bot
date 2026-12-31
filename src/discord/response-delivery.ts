import { AttachmentBuilder } from "discord.js";
import { extractCodeArtifacts } from "../ai/code-artifacts.js";
import type { ConversationRequest } from "./message-intake.js";

const DISCORD_MESSAGE_LIMIT = 1_900;

function splitMessage(content: string): string[] {
  const lines = content.trim().split(/(?<=\\n)/u);
  const chunks: string[] = [];
  let current = "";
  let openFence: string | null = null;
  const pushCurrent = (): void => {
    if (!current.trim()) return;
    chunks.push(openFence ? current.trimEnd() + "\\n" + openFence.slice(0, 3) : current.trimEnd());
    current = openFence ? openFence + "\\n" : "";
  };
  for (const line of lines) {
    const fenceMatch = line.trim().match(/^(```+|~~~+)(.*)$/u);
    if (current.length + line.length > DISCORD_MESSAGE_LIMIT - (openFence ? 4 : 0)) pushCurrent();
    if (current.length + line.length > DISCORD_MESSAGE_LIMIT) {
      let remaining = line;
      while (remaining.length > DISCORD_MESSAGE_LIMIT - current.length) {
        const available = DISCORD_MESSAGE_LIMIT - current.length;
        current += remaining.slice(0, available);
        remaining = remaining.slice(available);
        pushCurrent();
      }
      current += remaining;
    } else current += line;
    if (fenceMatch) openFence = openFence ? null : fenceMatch[1] + fenceMatch[2];
  }
  if (current.trim()) {
    if (openFence) current = current.trimEnd() + "\\n" + openFence.slice(0, 3);
    chunks.push(current.trimEnd());
  }
  return chunks;
}

/** Sends AI output as plain text, bypassing the server-wide embed presentation policy. */
export async function deliverConversationResponse(request: ConversationRequest, response: string): Promise<void> {
  const chunks = splitMessage(response);
  if (!chunks.length) return;
  const codeFiles = extractCodeArtifacts(response).map(artifact =>
    new AttachmentBuilder(Buffer.from(artifact.content, "utf8"), { name: artifact.name }),
  );
  const sourceChannel = request.sourceMessage.channel as any;
  if (request.destination === "dm") {
    try {
      for (const [index, chunk] of chunks.entries()) {
        await request.sourceMessage.author.send({
          content: chunk,
          ...(index === 0 && codeFiles.length ? { files: codeFiles } : {}),
          allowedMentions: { parse: [] },
          __plainTextAI: true,
        } as never);
      }
      return;
    } catch {
      await sourceChannel.send({
        content: "مش قادر أبعتلك رسالة خاصة. فعّل استقبال الرسائل الخاصة من أعضاء السيرفر وجرب تاني.",
        reply: { messageReference: request.sourceMessage.id },
        allowedMentions: { repliedUser: true, parse: [] },
        __plainTextAI: true,
      } as never);
      return;
    }
  }
  for (const [index, chunk] of chunks.entries()) {
    await sourceChannel.send({
      content: chunk,
      reply: { messageReference: request.sourceMessage.id },
      ...(index === 0 && codeFiles.length ? { files: codeFiles } : {}),
      allowedMentions: { repliedUser: index === 0, parse: [] },
      __plainTextAI: true,
    } as never);
  }
}
