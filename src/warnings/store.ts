// @ts-nocheck
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { WARNING_WINDOW_MS } from "./policy.ts";

export type StoredWarning = {
  issuedAt: number;
  moderatorId: string;
  reason: string;
};

type WarningStore = Record<string, Record<string, StoredWarning[]>>;
type StoreUpdate<T> = { result: T; changed: boolean };

export const WARNING_DURATION_MS = WARNING_WINDOW_MS;
const dataPath = join(dirname(fileURLToPath(import.meta.url)), "../../data/warnings.json");
let storePromise: Promise<WarningStore> | undefined;
let operationQueue = Promise.resolve();
let storeNeedsPersistence = false;
let expirationTimer: NodeJS.Timeout | undefined;

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

async function loadStore(): Promise<WarningStore> {
  try {
    const parsed: unknown = JSON.parse(await readFile(dataPath, "utf8"));
    if (!isRecord(parsed)) throw new Error(`Warning store must contain a JSON object: ${dataPath}`);
    const store: WarningStore = {};
    for (const [guildId, rawGuild] of Object.entries(parsed)) {
      if (!isRecord(rawGuild)) throw new Error(`Invalid warning guild entry: ${guildId}`);
      const guild: Record<string, StoredWarning[]> = {};
      for (const [memberId, rawWarnings] of Object.entries(rawGuild)) {
        if (typeof rawWarnings === "number") {
          if (!Number.isInteger(rawWarnings) || rawWarnings < 0) throw new Error(`Invalid warning count for ${guildId}/${memberId}`);
          guild[memberId] = Array.from({ length: rawWarnings }, () => ({
            issuedAt: Date.now(), moderatorId: "legacy", reason: "سجل قديم قبل تحديث نظام التحذيرات",
          }));
          storeNeedsPersistence = true;
          continue;
        }
        if (!Array.isArray(rawWarnings)) throw new Error(`Invalid warnings for ${guildId}/${memberId}`);
        guild[memberId] = rawWarnings.map((raw) => {
          if (!isRecord(raw) || typeof raw.issuedAt !== "number" || !Number.isFinite(raw.issuedAt) || raw.issuedAt < 0) {
            throw new Error(`Invalid warning record for ${guildId}/${memberId}`);
          }
          return {
            issuedAt: raw.issuedAt,
            moderatorId: typeof raw.moderatorId === "string" ? raw.moderatorId : "legacy",
            reason: typeof raw.reason === "string" ? raw.reason : "سجل قديم قبل تحديث نظام التحذيرات",
          };
        });
      }
      store[guildId] = guild;
    }
    return store;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return {};
    throw error;
  }
}

async function getStore() {
  storePromise ??= loadStore();
  return storePromise;
}

// All warnings for a member expire together four days after their latest warning.
function removeExpiredWarnings(store: WarningStore, now: number) {
  let changed = false;
  for (const [guildId, guild] of Object.entries(store)) {
    for (const [memberId, warnings] of Object.entries(guild)) {
      const latest = warnings.reduce((value, warning) => Math.max(value, warning.issuedAt), 0);
      if (warnings.length && latest + WARNING_DURATION_MS <= now) {
        delete guild[memberId];
        changed = true;
      }
    }
    if (Object.keys(guild).length === 0) delete store[guildId];
  }
  return changed;
}

function scheduleNextExpiration(store: WarningStore) {
  if (expirationTimer) clearTimeout(expirationTimer);
  expirationTimer = undefined;
  let next = Number.POSITIVE_INFINITY;
  for (const guild of Object.values(store)) {
    for (const warnings of Object.values(guild)) {
      if (!warnings.length) continue;
      const latest = warnings.reduce((value, warning) => Math.max(value, warning.issuedAt), 0);
      next = Math.min(next, latest + WARNING_DURATION_MS);
    }
  }
  if (!Number.isFinite(next)) return;
  expirationTimer = setTimeout(() => {
    expirationTimer = undefined;
    void expireWarnings().catch((error) => console.error("Warning expiration failed:", error));
  }, Math.max(0, next - Date.now()));
  expirationTimer.unref();
}

async function persistStore(store: WarningStore) {
  await mkdir(dirname(dataPath), { recursive: true });
  const temporaryPath = `${dataPath}.${process.pid}.tmp`;
  await writeFile(temporaryPath, `${JSON.stringify(store, null, 2)}\\n`, "utf8");
  await rename(temporaryPath, dataPath);
}

function updateStore<T>(updater: (store: WarningStore, now: number) => StoreUpdate<T>) {
  const operation = operationQueue.then(async () => {
    const store = await getStore();
    const update = updater(store, Date.now());
    if (update.changed || storeNeedsPersistence) {
      await persistStore(store);
      storeNeedsPersistence = false;
    }
    scheduleNextExpiration(store);
    return update.result;
  });
  operationQueue = operation.then(() => undefined, () => undefined);
  return operation;
}

export async function initializeWarningStore() {
  await updateStore((store, now) => ({ result: undefined, changed: removeExpiredWarnings(store, now) }));
}

export function addWarning(guildId: string, memberId: string, moderatorId = "unknown", reason = "") {
  return updateStore((store, now) => {
    removeExpiredWarnings(store, now);
    const warnings = (store[guildId] ??= {})[memberId] ??= [];
    if (warnings.length >= 9) return { result: 9, changed: false };
    warnings.push({ issuedAt: now, moderatorId, reason: reason.slice(0, 1000) });
    return { result: warnings.length, changed: true };
  });
}

export function removeWarning(guildId: string, memberId: string) {
  return updateStore((store, now) => {
    const changed = removeExpiredWarnings(store, now);
    const guild = store[guildId];
    const warnings = guild?.[memberId];
    if (!warnings?.length) return { result: 0, changed };
    warnings.shift();
    if (!warnings.length) delete guild[memberId];
    if (guild && Object.keys(guild).length === 0) delete store[guildId];
    return { result: warnings.length, changed: true };
  });
}

export async function getWarningCount(guildId: string, memberId: string): Promise<number> {
  return updateStore((store, now) => {
    const changed = removeExpiredWarnings(store, now);
    return { result: store[guildId]?.[memberId]?.length ?? 0, changed };
  });
}

export async function getWarningRecords(guildId: string, memberId: string): Promise<StoredWarning[]> {
  return updateStore((store, now) => {
    const changed = removeExpiredWarnings(store, now);
    const records = store[guildId]?.[memberId] ?? [];
    return { result: records.map((warning) => ({ ...warning })), changed };
  });
}

export async function getRecentWarnings(guildId: string, limit = 10): Promise<Array<StoredWarning & { memberId: string }>> {
  return updateStore((store, now) => {
    const changed = removeExpiredWarnings(store, now);
    const records = Object.entries(store[guildId] ?? {}).flatMap(([memberId, warnings]) =>
      warnings.map((warning) => ({ ...warning, memberId })));
    records.sort((a, b) => b.issuedAt - a.issuedAt);
    return { result: records.slice(0, Math.max(1, Math.min(25, limit))), changed };
  });
}

export function resetWarnings(guildId: string, memberId: string) {
  return updateStore((store, now) => {
    const changed = removeExpiredWarnings(store, now);
    const guild = store[guildId];
    if (!guild?.[memberId]) return { result: undefined, changed };
    delete guild[memberId];
    if (Object.keys(guild).length === 0) delete store[guildId];
    return { result: undefined, changed: true };
  });
}

export function expireWarnings() {
  return updateStore((store, now) => ({ result: undefined, changed: removeExpiredWarnings(store, now) }));
}
