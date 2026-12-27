import type { ConversationRequest } from "../discord/message-intake.js";
import { deliverConversationResponse } from "../discord/response-delivery.js";
import type { AIProvider } from "./provider.js";
import { ConversationContextStore } from "./conversation-context.js";
import { buildDiscordContext } from "./discord-context.js";

export type ConversationServiceDependencies = {
  provider: AIProvider;
  contextStore: ConversationContextStore;
};

function detectLanguage(prompt: string): "ar" | "en" | "auto" {
  if (/[\u0600-\u06FF]/u.test(prompt)) return "ar";
  if (/[A-Za-z]/u.test(prompt)) return "en";
  return "auto";
}

/** Runs one complete conversation turn with isolated, persistent history. */
export async function handleConversationRequest(
  request: ConversationRequest,
  dependencies: ConversationServiceDependencies,
): Promise<void> {
  const scope = {
    guildId: request.sourceMessage.guildId ?? "direct-messages",
    channelId: request.sourceMessage.channelId,
    userId: request.sourceMessage.author.id,
  };

  const previousMessages = dependencies.contextStore.getMessages(scope);
  const referencedBotText = request.repliedToBotMessage?.content?.trim();
  if (referencedBotText &&
      previousMessages.at(-1)?.role !== "assistant" &&
      !previousMessages.some((message) => message.role === "assistant" && message.content === referencedBotText)) {
    previousMessages.push({ role: "assistant", content: referencedBotText });
  }

  const currentUserMessage = { role: "user" as const, content: request.prompt };
  const response = await dependencies.provider.generateReply({
    messages: [...previousMessages, currentUserMessage],
    language: detectLanguage(request.prompt),
    ...(buildDiscordContext(request.sourceMessage)
      ? { context: buildDiscordContext(request.sourceMessage) }
      : {}),
  });

  const normalizedResponse = response.trim();
  if (!normalizedResponse) throw new Error("The AI provider returned an empty response.");

  dependencies.contextStore.addMessage(scope, currentUserMessage);
  dependencies.contextStore.addMessage(scope, { role: "assistant", content: normalizedResponse });
  await deliverConversationResponse(request, normalizedResponse);
}
