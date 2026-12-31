import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";

export type AntiRaidConfig = { enabled: boolean; timeoutMinutes: number; updatedAt: number };
type Store = Record<string, AntiRaidConfig>;
const databasePath = process.env.DATABASE_PATH?.trim() || "/data/storage/bot.sqlite";
const filePath = join(dirname(databasePath), "anti-raid.json");
let cache: Promise<Store> | undefined;
let queue: Promise<unknown> = Promise.resolve();

async function load(): Promise<Store> {
  try {
    const parsed: unknown = JSON.parse(await readFile(filePath, "utf8"));
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error("Invalid anti-raid store.");
    const result: Store = {};
    for (const [guildId, value] of Object.entries(parsed)) {
      if (!value || typeof value !== "object" || Array.isArray(value)) continue;
      const item = value as Record<string, unknown>;
      result[guildId] = {
        enabled: item.enabled === true,
        timeoutMinutes: typeof item.timeoutMinutes === "number" && Number.isInteger(item.timeoutMinutes)
          ? Math.min(40320, Math.max(1, item.timeoutMinutes)) : 5,
        updatedAt: typeof item.updatedAt === "number" ? item.updatedAt : 0,
      };
    }
    return result;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return {};
    throw error;
  }
}
async function getStore(): Promise<Store> { cache ??= load(); return cache; }
async function save(store: Store): Promise<void> {
  await mkdir(dirname(filePath), { recursive: true });
  const temp = `${filePath}.${process.pid}.tmp`;
  await writeFile(temp, JSON.stringify(store, null, 2) + "\n", "utf8");
  await rename(temp, filePath);
}
export async function getAntiRaidConfig(guildId: string): Promise<AntiRaidConfig> {
  const item = (await getStore())[guildId];
  return item ? { ...item } : { enabled: false, timeoutMinutes: 5, updatedAt: 0 };
}
export function setAntiRaidConfig(guildId: string, changes: Partial<Pick<AntiRaidConfig, "enabled" | "timeoutMinutes">>): Promise<AntiRaidConfig> {
  const operation = queue.then(async () => {
    const store = await getStore();
    const current = store[guildId] ?? { enabled: false, timeoutMinutes: 5, updatedAt: 0 };
    const next = {
      enabled: changes.enabled ?? current.enabled,
      timeoutMinutes: changes.timeoutMinutes === undefined ? current.timeoutMinutes : Math.min(40320, Math.max(1, Math.trunc(changes.timeoutMinutes))),
      updatedAt: Date.now(),
    };
    store[guildId] = next;
    await save(store);
    return { ...next };
  });
  queue = operation.then(() => undefined, () => undefined);
  return operation;
}
