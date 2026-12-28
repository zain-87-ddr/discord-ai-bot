import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

// Store moderation settings beside the bot database so every settings module
// shares the same persistent volume.
const databasePath = process.env.DATABASE_PATH?.trim() || "/data/storage/bot.sqlite";
const dataPath = join(dirname(databasePath), "bad-words.json");
// Migrate from the former BOT_DATA_DIR location if it differs.
const legacyDataPath = join(process.env.BOT_DATA_DIR?.trim() || "/data/storage", "bad-words.json");
const sourceLegacyDataPath = join(dirname(fileURLToPath(import.meta.url)), "../../data/bad-words.json");
type Store = Record<string, { enabled: boolean; words: string[]; updatedAt: number }>;
let cache: Promise<Store> | undefined;
let queue: Promise<unknown> = Promise.resolve();

async function load(): Promise<Store> {
  try {
    let raw: string;
    try { raw = await readFile(dataPath, "utf8"); }
    catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
      try {
        raw = await readFile(legacyDataPath, "utf8");
      } catch (legacyError) {
        if ((legacyError as NodeJS.ErrnoException).code !== "ENOENT") throw legacyError;
        raw = await readFile(sourceLegacyDataPath, "utf8");
      }
    }
    const value: unknown = JSON.parse(raw);
    if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("Invalid bad words store.");
    const result: Store = {};
    for (const [guildId, raw] of Object.entries(value)) {
      if (!raw || typeof raw !== "object" || Array.isArray(raw)) continue;
      const item = raw as Record<string, unknown>;
      result[guildId] = {
        enabled: item.enabled === true,
        words: Array.isArray(item.words) ? [...new Set(item.words.filter((word): word is string => typeof word === "string").map(word => word.trim()).filter(Boolean))].slice(0, 500) : [],
        updatedAt: typeof item.updatedAt === "number" ? item.updatedAt : 0,
      };
    }
    return result;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return {};
    throw error;
  }
}
async function getStore() { cache ??= load(); return cache; }
async function save(store: Store) {
  await mkdir(dirname(dataPath), { recursive: true });
  const temp = dataPath + "." + process.pid + ".tmp";
  await writeFile(temp, JSON.stringify(store, null, 2) + "\n", "utf8");
  await rename(temp, dataPath);
}
function update<T>(fn: (store: Store) => T): Promise<T> {
  const next = queue.then(async () => { const store = await getStore(); const result = fn(store); await save(store); return result; });
  queue = next.then(() => undefined, () => undefined);
  return next;
}
export async function getBadWordsConfig(guildId: string) {
  const store = await getStore();
  const item = store[guildId] ?? { enabled: false, words: [], updatedAt: 0 };
  return { enabled: item.enabled, words: [...item.words], updatedAt: item.updatedAt };
}
export function setBadWordsConfig(guildId: string, enabled: boolean, words: string[]) {
  return update(store => {
    const item = { enabled, words: [...new Set(words.map(word => word.trim()).filter(Boolean))].slice(0, 500), updatedAt: Date.now() };
    store[guildId] = item;
    return { ...item, words: [...item.words] };
  });
}
