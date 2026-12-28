import { mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { DatabaseSync } from "node:sqlite";

export type TournamentConfig = {
  guildId: string;
  title: string;
  description: string;
  registrationChannelId: string;
  reviewChannelId: string;
  participantRoleId: string;
  status: "open" | "closed";
  createdAt: number;
};

export type TournamentApplication = {
  id: string;
  guildId: string;
  userId: string;
  playerName: string;
  gameName: string;
  extra: string;
  status: "pending" | "accepted" | "rejected";
  createdAt: number;
};

export class TournamentStore {
  private readonly db: DatabaseSync;

  constructor(databasePath = process.env.DATABASE_PATH?.trim() || resolve(process.env.BOT_DATA_DIR || "/data/storage", "bot.sqlite")) {
    const path = databasePath === ":memory:" ? databasePath : resolve(databasePath);
    if (path !== ":memory:") mkdirSync(dirname(path), { recursive: true });
    this.db = new DatabaseSync(path);
    this.db.exec(`
      PRAGMA journal_mode = WAL;
      CREATE TABLE IF NOT EXISTS tournament_config (
        guild_id TEXT PRIMARY KEY,
        title TEXT NOT NULL,
        description TEXT NOT NULL,
        registration_channel_id TEXT NOT NULL,
        review_channel_id TEXT NOT NULL,
        participant_role_id TEXT NOT NULL,
        status TEXT NOT NULL CHECK(status IN ('open','closed')),
        created_at INTEGER NOT NULL
      ) STRICT;
      CREATE TABLE IF NOT EXISTS tournament_applications (
        id TEXT PRIMARY KEY,
        guild_id TEXT NOT NULL,
        user_id TEXT NOT NULL,
        player_name TEXT NOT NULL,
        game_name TEXT NOT NULL,
        extra TEXT NOT NULL DEFAULT '',
        status TEXT NOT NULL CHECK(status IN ('pending','accepted','rejected')),
        created_at INTEGER NOT NULL,
        UNIQUE(guild_id, user_id),
        FOREIGN KEY(guild_id) REFERENCES tournament_config(guild_id) ON DELETE CASCADE
      ) STRICT;
    `);
  }

  setConfig(config: Omit<TournamentConfig, "createdAt" | "status">): TournamentConfig {
    const now = Date.now();
    this.db.prepare(`
      INSERT INTO tournament_config (guild_id,title,description,registration_channel_id,review_channel_id,participant_role_id,status,created_at)
      VALUES (?,?,?,?,?,?,'open',?)
      ON CONFLICT(guild_id) DO UPDATE SET title=excluded.title, description=excluded.description,
      registration_channel_id=excluded.registration_channel_id, review_channel_id=excluded.review_channel_id,
      participant_role_id=excluded.participant_role_id, status='open', created_at=excluded.created_at
    `).run(config.guildId, config.title, config.description, config.registrationChannelId, config.reviewChannelId, config.participantRoleId, now);
    return this.getConfig(config.guildId)!;
  }

  getConfig(guildId: string): TournamentConfig | null {
    const row = this.db.prepare("SELECT * FROM tournament_config WHERE guild_id=?").get(guildId) as Record<string, unknown> | undefined;
    return row ? this.mapConfig(row) : null;
  }

  listOpen(): TournamentConfig[] {
    const rows = this.db.prepare("SELECT * FROM tournament_config WHERE status='open' ORDER BY created_at DESC").all() as Record<string, unknown>[];
    return rows.map((row) => this.mapConfig(row));
  }

  setStatus(guildId: string, status: "open" | "closed"): void {
    this.db.prepare("UPDATE tournament_config SET status=? WHERE guild_id=?").run(status, guildId);
  }

  createApplication(input: Omit<TournamentApplication, "status" | "createdAt">): TournamentApplication {
    const now = Date.now();
    this.db.prepare(`
      INSERT INTO tournament_applications (id,guild_id,user_id,player_name,game_name,extra,status,created_at)
      VALUES (?,?,?,?,?,?,'pending',?)
    `).run(input.id, input.guildId, input.userId, input.playerName, input.gameName, input.extra, now);
    return this.getApplication(input.id)!;
  }

  getApplication(id: string): TournamentApplication | null {
    const row = this.db.prepare("SELECT * FROM tournament_applications WHERE id=?").get(id) as Record<string, unknown> | undefined;
    return row ? this.mapApplication(row) : null;
  }

  setApplicationStatus(id: string, status: "accepted" | "rejected"): void {
    this.db.prepare("UPDATE tournament_applications SET status=? WHERE id=? AND status='pending'").run(status, id);
  }

  count(guildId: string): { pending: number; accepted: number; rejected: number } {
    const rows = this.db.prepare("SELECT status, COUNT(*) AS total FROM tournament_applications WHERE guild_id=? GROUP BY status").all(guildId) as Array<{status:string;total:number}>;
    const result = { pending: 0, accepted: 0, rejected: 0 };
    for (const row of rows) if (row.status in result) result[row.status as keyof typeof result] = Number(row.total);
    return result;
  }

  close(): void { this.db.close(); }

  private mapConfig(row: Record<string, unknown>): TournamentConfig {
    return {
      guildId: String(row.guild_id), title: String(row.title), description: String(row.description),
      registrationChannelId: String(row.registration_channel_id), reviewChannelId: String(row.review_channel_id),
      participantRoleId: String(row.participant_role_id), status: row.status as "open" | "closed",
      createdAt: Number(row.created_at),
    };
  }

  private mapApplication(row: Record<string, unknown>): TournamentApplication {
    return {
      id: String(row.id), guildId: String(row.guild_id), userId: String(row.user_id),
      playerName: String(row.player_name), gameName: String(row.game_name), extra: String(row.extra),
      status: row.status as "pending" | "accepted" | "rejected", createdAt: Number(row.created_at),
    };
  }
}
