import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";

export type DashboardConfig = Record<string, string | boolean>;
const databasePath = process.env.DATABASE_PATH?.trim() || "/data/storage/bot.sqlite";
const storageDirectory = process.env.BOT_DATA_DIR?.trim() || dirname(databasePath);
const filePath = join(storageDirectory, "dashboard-config.json");
const legacyFilePath = join(process.cwd(), "data/dashboard-config.json");
let writeQueue: Promise<void> = Promise.resolve();

async function readAll(): Promise<Record<string, DashboardConfig>> {
  try {
    try {
      return JSON.parse(await readFile(filePath, "utf8")) as Record<string, DashboardConfig>;
    } catch (persistentError) {
      if ((persistentError as NodeJS.ErrnoException).code !== "ENOENT") throw persistentError;
      // One-time compatibility read from the old app-directory location.
      return JSON.parse(await readFile(legacyFilePath, "utf8")) as Record<string, DashboardConfig>;
    }
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return {};
    throw error;
  }
}

export async function getDashboardConfig(guildId: string): Promise<DashboardConfig> {
  const all = await readAll();
  return all[guildId] ?? {};
}

export async function setDashboardConfig(guildId: string, config: DashboardConfig): Promise<DashboardConfig> {
  const clean: DashboardConfig = {};
  for (const [key, value] of Object.entries(config)) {
    if (!key.trim() || key.length > 100 || !(typeof value === "string" || typeof value === "boolean")) {
      throw new Error("Invalid dashboard setting.");
    }
    if (typeof value === "string" && value.length > 5000) throw new Error("A setting is too long.");
    clean[key] = value;
  }
  const operation = writeQueue.then(async () => {
    const all = await readAll();
    all[guildId] = clean;
    await mkdir(dirname(filePath), { recursive: true });
    const temp = filePath + ".tmp";
    await writeFile(temp, JSON.stringify(all, null, 2), "utf8");
    await rename(temp, filePath);
  });
  writeQueue = operation.catch(() => undefined);
  await operation;
  return clean;
}
