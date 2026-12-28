import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";

export type ProtectionSettings = {
  antiSpam: boolean;
  antiLink: boolean;
  antiMassMention: boolean;
  antiNuke: boolean;
};

const databasePath = process.env.DATABASE_PATH?.trim() || "/data/storage/bot.sqlite";
const filePath = join(dirname(databasePath), "protection-settings.json");
const defaults: ProtectionSettings = {
  antiSpam: true,
  antiLink: true,
  antiMassMention: true,
  antiNuke: true,
};

type Store = Record<string, ProtectionSettings>;
let cache: Promise<Store> | undefined;
let queue: Promise<unknown> = Promise.resolve();

async function load(): Promise<Store> {
  try {
    const raw = await readFile(filePath, "utf8");
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      throw new Error("Invalid protection settings store.");
    }
    const store: Store = {};
    for (const [guildId, value] of Object.entries(parsed)) {
      if (!value || typeof value !== "object" || Array.isArray(value)) continue;
      const item = value as Record<string, unknown>;
      store[guildId] = {
        antiSpam: typeof item.antiSpam === "boolean" ? item.antiSpam : defaults.antiSpam,
        antiLink: typeof item.antiLink === "boolean" ? item.antiLink : defaults.antiLink,
        antiMassMention: typeof item.antiMassMention === "boolean" ? item.antiMassMention : defaults.antiMassMention,
        antiNuke: typeof item.antiNuke === "boolean" ? item.antiNuke : defaults.antiNuke,
      };
    }
    return store;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return {};
    throw error;
  }
}

async function getStore() {
  cache ??= load();
  return cache;
}

export async function getProtectionSettings(guildId: string): Promise<ProtectionSettings> {
  const store = await getStore();
  return { ...(store[guildId] ?? defaults) };
}

export async function isProtectionEnabled(guildId: string, key: keyof ProtectionSettings): Promise<boolean> {
  const settings = await getProtectionSettings(guildId);
  return settings[key];
}

export function setProtectionSettings(guildId: string, changes: Partial<ProtectionSettings>): Promise<ProtectionSettings> {
  const operation = queue.then(async () => {
    const store = await getStore();
    const current = store[guildId] ?? { ...defaults };
    const updated = { ...current, ...changes };
    store[guildId] = updated;
    await mkdir(dirname(filePath), { recursive: true });
    const temporaryPath = `${filePath}.${process.pid}.tmp`;
    await writeFile(temporaryPath, `${JSON.stringify(store, null, 2)}\\n`, "utf8");
    await rename(temporaryPath, filePath);
    return { ...updated };
  });
  queue = operation.then(() => undefined, () => undefined);
  return operation;
}
