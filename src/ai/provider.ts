export type AIMessage = {
  role: "user" | "assistant";
  content: string;
};

export type AIReplyInput = {
  /**
   * The current conversation history, ordered from oldest to newest.
   * The current user message must be included as the final message.
   */
  messages: AIMessage[];
  language: "ar" | "en" | "auto";
};

export type AIProvider = {
  generateReply(input: AIReplyInput): Promise<string>;
};
