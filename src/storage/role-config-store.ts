import { mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { DatabaseSync } from "node:sqlite";

export type RoleTier = "upper" | "staff";

export type GuildRoleConfiguration = {
  guildId: string;
  upperRoleIds: string[];
  staffRoleIds: string[];
  updatedAt: number;
};

/** SQLite-backed configuration store. Use a persistent disk in production. */
export class RoleConfigStore {
  private readonly database: DatabaseSync;

  constructor(databasePath = process.env.DATABASE_PATH?.trim() || resolve(process.env.BOT_DATA_DIR || "/data/storage", "bot.sqlite")) {
    const resolvedPath = databasePath === ":memory:" ? databasePath : resolve(databasePath);

    if (resolvedPath !== ":memory:") {
      mkdirSync(dirname(resolvedPath), { recursive: true });
    }

    this.database = new DatabaseSync(resolvedPath);
    this.database.exec(`
      PRAGMA journal_mode = WAL;
      PRAGMA foreign_keys = ON;
      CREATE TABLE IF NOT EXISTS guild_role_config (
        guild_id TEXT PRIMARY KEY,
        upper_role_ids TEXT NOT NULL DEFAULT '[]',
        staff_role_ids TEXT NOT NULL DEFAULT '[]',
        updated_at INTEGER NOT NULL
      ) STRICT;
    `);
  }

  get(guildId: string): GuildRoleConfiguration {
    const row = this.database
      .prepare("SELECT guild_id, upper_role_ids, staff_role_ids, updated_at FROM guild_role_config WHERE guild_id = ?")
      .get(guildId) as
      | { guild_id: string; upper_role_ids: string; staff_role_ids: string; updated_at: number }
      | undefined;

    if (!row) {
      return { guildId, upperRoleIds: [], staffRoleIds: [], updatedAt: 0 };
    }

    return {
      guildId: row.guild_id,
      upperRoleIds: JSON.parse(row.upper_role_ids) as string[],
      staffRoleIds: JSON.parse(row.staff_role_ids) as string[],
      updatedAt: row.updated_at,
    };
  }

  setRoles(guildId: string, tier: RoleTier, roleIds: string[]): GuildRoleConfiguration {
    const uniqueRoleIds = [...new Set(roleIds)];
    const column = tier === "upper" ? "upper_role_ids" : "staff_role_ids";
    this.database.prepare(`
      INSERT INTO guild_role_config (guild_id, ${column}, updated_at)
      VALUES (?, ?, ?)
      ON CONFLICT(guild_id) DO UPDATE SET
        ${column} = excluded.${column},
        updated_at = excluded.updated_at
    `).run(guildId, JSON.stringify(uniqueRoleIds), Date.now());

    return this.get(guildId);
  }

  close(): void {
    this.database.close();
  }
}
