import { mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { DatabaseSync } from "node:sqlite";
import type { AIMessage } from "./provider.js";

export type ConversationScope = {
  guildId: string;
  channelId: string;
  userId: string;
};

/**
 * SQLite-backed bounded conversation history.
 * Pass ":memory:" for isolated tests; production should use the bot's persistent DATABASE_PATH.
 */
export class ConversationContextStore {
  private readonly database: DatabaseSync;

  constructor(
    private readonly maxMessages = 20,
    databasePath = ":memory:",
    private readonly retentionDays = 30,
  ) {
    if (!Number.isInteger(maxMessages) || maxMessages < 2) {
      throw new RangeError("maxMessages must be an integer greater than or equal to 2.");
    }
    if (!Number.isInteger(retentionDays) || retentionDays < 1) {
      throw new RangeError("retentionDays must be a positive integer.");
    }

    const resolvedPath = databasePath === ":memory:" ? databasePath : resolve(databasePath);
    if (resolvedPath !== ":memory:") mkdirSync(dirname(resolvedPath), { recursive: true });
    this.database = new DatabaseSync(resolvedPath);
    this.database.exec(`
      PRAGMA journal_mode = WAL;
      CREATE TABLE IF NOT EXISTS ai_conversation_messages (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        guild_id TEXT NOT NULL,
        channel_id TEXT NOT NULL,
        user_id TEXT NOT NULL,
        role TEXT NOT NULL CHECK(role IN ('user', 'assistant')),
        content TEXT NOT NULL,
        created_at INTEGER NOT NULL
      ) STRICT;
      CREATE INDEX IF NOT EXISTS idx_ai_conversation_scope
        ON ai_conversation_messages(guild_id, channel_id, user_id, id DESC);
      CREATE INDEX IF NOT EXISTS idx_ai_conversation_created
        ON ai_conversation_messages(created_at);
    `);
    this.pruneExpired();
  }

  getMessages(scope: ConversationScope): AIMessage[] {
    const rows = this.database.prepare(`
      SELECT role, content
      FROM ai_conversation_messages
      WHERE guild_id = ? AND channel_id = ? AND user_id = ?
      ORDER BY id DESC
      LIMIT ?
    `).all(scope.guildId, scope.channelId, scope.userId, this.maxMessages) as Array<{
      role: "user" | "assistant";
      content: string;
    }>;

    return rows.reverse().map((message) => ({ ...message }));
  }

  addMessage(scope: ConversationScope, message: AIMessage): void {
    this.database.prepare(`
      INSERT INTO ai_conversation_messages
        (guild_id, channel_id, user_id, role, content, created_at)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(scope.guildId, scope.channelId, scope.userId, message.role, message.content, Date.now());

    this.database.prepare(`
      DELETE FROM ai_conversation_messages
      WHERE guild_id = ? AND channel_id = ? AND user_id = ?
        AND id NOT IN (
          SELECT id FROM ai_conversation_messages
          WHERE guild_id = ? AND channel_id = ? AND user_id = ?
          ORDER BY id DESC LIMIT ?
        )
    `).run(
      scope.guildId, scope.channelId, scope.userId,
      scope.guildId, scope.channelId, scope.userId, this.maxMessages,
    );
  }

  clear(scope: ConversationScope): void {
    this.database.prepare(`
      DELETE FROM ai_conversation_messages
      WHERE guild_id = ? AND channel_id = ? AND user_id = ?
    `).run(scope.guildId, scope.channelId, scope.userId);
  }

  pruneExpired(now = Date.now()): void {
    const cutoff = now - this.retentionDays * 24 * 60 * 60 * 1000;
    this.database.prepare("DELETE FROM ai_conversation_messages WHERE created_at < ?").run(cutoff);
  }

  close(): void {
    this.database.close();
  }
}
