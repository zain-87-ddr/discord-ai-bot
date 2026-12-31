import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
type Config = { enabled: boolean; updatedAt: number };
type Store = Record<string, Config>;
const databasePath = process.env.DATABASE_PATH?.trim() || "/data/storage/bot.sqlite";
const filePath = join(dirname(databasePath), "quiet-chat.json");
let cache: Promise<Store> | undefined;
let queue: Promise<unknown> = Promise.resolve();
async function load(): Promise<Store> {
  try {
    const parsed: unknown = JSON.parse(await readFile(filePath, "utf8"));
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error("Invalid quiet-chat store.");
    const result: Store = {};
    for (const [id, value] of Object.entries(parsed)) {
      if (value && typeof value === "object" && !Array.isArray(value)) {
        result[id] = { enabled: (value as Record<string, unknown>).enabled === true, updatedAt: Number((value as Record<string, unknown>).updatedAt) || 0 };
      }
    }
    return result;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return {};
    throw error;
  }
}
async function getStore(): Promise<Store> { cache ??= load(); return cache; }
export async function getQuietChatConfig(guildId: string): Promise<Config> {
  const item = (await getStore())[guildId];
  return item ? { ...item } : { enabled: false, updatedAt: 0 };
}
export function setQuietChatConfig(guildId: string, enabled: boolean): Promise<Config> {
  const operation = queue.then(async () => {
    const store = await getStore();
    const next = { enabled, updatedAt: Date.now() };
    store[guildId] = next;
    await mkdir(dirname(filePath), { recursive: true });
    const temp = `${filePath}.${process.pid}.tmp`;
    await writeFile(temp, JSON.stringify(store, null, 2) + "\n", "utf8");
    await rename(temp, filePath);
    return { ...next };
  });
  queue = operation.then(() => undefined, () => undefined);
  return operation;
}
