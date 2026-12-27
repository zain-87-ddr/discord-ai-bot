import type { AIMessage } from "./provider.js";

export type ConversationScope = {
  guildId: string;
  channelId: string;
  userId: string;
};

/**
 * Keeps a bounded conversation history in memory for each
 * server + channel + member combination.
 *
 * Histories are cleared when the bot process restarts.
 */
export class ConversationContextStore {
  private readonly conversations = new Map<string, AIMessage[]>();

  constructor(private readonly maxMessages = 20) {
    if (!Number.isInteger(maxMessages) || maxMessages < 2) {
      throw new RangeError("maxMessages must be an integer greater than or equal to 2.");
    }
  }

  getMessages(scope: ConversationScope): AIMessage[] {
    return (this.conversations.get(this.getKey(scope)) ?? []).map((message) => ({
      ...message,
    }));
  }

  addMessage(scope: ConversationScope, message: AIMessage): void {
    const key = this.getKey(scope);
    const history = this.conversations.get(key) ?? [];

    history.push({ ...message });

    if (history.length > this.maxMessages) {
      history.splice(0, history.length - this.maxMessages);
    }

    this.conversations.set(key, history);
  }

  clear(scope: ConversationScope): void {
    this.conversations.delete(this.getKey(scope));
  }

  private getKey(scope: ConversationScope): string {
    return JSON.stringify([scope.guildId, scope.channelId, scope.userId]);
  }
}
