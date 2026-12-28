// @ts-nocheck
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { WARNING_WINDOW_MS } from "./policy.ts";

export type WarningStatus = "active" | "expired" | "removed" | "cleared";
export type StoredWarning = {
  issuedAt: number;
  moderatorId: string;
  reason: string;
  status: WarningStatus;
};
type WarningStore = Record<string, Record<string, StoredWarning[]>>;
type StoreUpdate<T> = { result: T; changed: boolean };

export const WARNING_DURATION_MS = WARNING_WINDOW_MS;
const legacyDataPath = join(dirname(fileURLToPath(import.meta.url)), "../../data/warnings.json");
const dataPath = join(process.env.BOT_DATA_DIR || "/data/storage", "warnings.json");
let storePromise: Promise<WarningStore> | undefined;
let operationQueue = Promise.resolve();
let storeNeedsPersistence = false;
let expirationTimer: NodeJS.Timeout | undefined;
let warningResetNotifier: ((guildId: string, memberId: string) => Promise<void>) | undefined;
const pendingWarningResetNotifications = new Set<string>();

export function setWarningResetNotifier(notifier: (guildId: string, memberId: string) => Promise<void>) {
  warningResetNotifier = notifier;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

async function loadStore(): Promise<WarningStore> {
  try {
    const raw = await readFile(dataPath, "utf8").catch(async (error: NodeJS.ErrnoException) => {
      if (error.code !== "ENOENT") throw error;
      return readFile(legacyDataPath, "utf8");
    });
    // Older builds accidentally wrote the two literal characters "\n" after the JSON document.
    // Remove only that known trailing artifact; leave any other corruption visible instead of discarding data.
    const normalized = raw.replace(/\\n\s*$/u, "");
    const parsed: unknown = JSON.parse(normalized);
    if (!isRecord(parsed)) throw new Error(`Warning store must contain a JSON object: ${dataPath}`);
    const store: WarningStore = {};
    for (const [guildId, rawGuild] of Object.entries(parsed)) {
      if (!isRecord(rawGuild)) throw new Error(`Invalid warning guild entry: ${guildId}`);
      const guild: Record<string, StoredWarning[]> = {};
      for (const [memberId, rawWarnings] of Object.entries(rawGuild)) {
        if (typeof rawWarnings === "number") {
          if (!Number.isInteger(rawWarnings) || rawWarnings < 0) throw new Error(`Invalid warning count for ${guildId}/${memberId}`);
          guild[memberId] = Array.from({ length: rawWarnings }, () => ({
            issuedAt: Date.now(), moderatorId: "legacy", reason: "سجل قديم قبل تحديث نظام التحذيرات", status: "active" as const,
          }));
          storeNeedsPersistence = true;
          continue;
        }
        if (!Array.isArray(rawWarnings)) throw new Error(`Invalid warnings for ${guildId}/${memberId}`);
        guild[memberId] = rawWarnings.map((raw) => {
          if (!isRecord(raw) || typeof raw.issuedAt !== "number" || !Number.isFinite(raw.issuedAt) || raw.issuedAt < 0) {
            throw new Error(`Invalid warning record for ${guildId}/${memberId}`);
          }
          const rawStatus = raw.status;
          const status = rawStatus === "expired" || rawStatus === "removed" || rawStatus === "cleared" ? rawStatus : "active";
          return {
            issuedAt: raw.issuedAt,
            moderatorId: typeof raw.moderatorId === "string" ? raw.moderatorId : "legacy",
            reason: typeof raw.reason === "string" ? raw.reason : "سجل قديم قبل تحديث نظام التحذيرات",
            status,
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

// A member's active warnings expire together four days after their latest active warning.
// Historical records remain available to the warns and last w commands.
function removeExpiredWarnings(store: WarningStore, now: number) {
  let changed = false;
  for (const [guildId, guild] of Object.entries(store)) {
    for (const [memberId, warnings] of Object.entries(guild)) {
      const active = warnings.filter((warning) => warning.status === "active");
      if (!active.length) continue;
      const latest = active.reduce((value, warning) => Math.max(value, warning.issuedAt), 0);
      if (latest + WARNING_DURATION_MS <= now) {
        for (const warning of active) warning.status = "expired";
        pendingWarningResetNotifications.add(`${guildId}:${memberId}`);
        changed = true;
      }
    }
  }
  return changed;
}

function scheduleNextExpiration(store: WarningStore) {
  if (expirationTimer) clearTimeout(expirationTimer);
  expirationTimer = undefined;
  let next = Number.POSITIVE_INFINITY;
  for (const guild of Object.values(store)) {
    for (const warnings of Object.values(guild)) {
      const active = warnings.filter((warning) => warning.status === "active");
      if (!active.length) continue;
      const latest = active.reduce((value, warning) => Math.max(value, warning.issuedAt), 0);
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
  await writeFile(temporaryPath, `${JSON.stringify(store, null, 2)}\n`, "utf8");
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
    if (warningResetNotifier && pendingWarningResetNotifications.size) {
      const notifications = [...pendingWarningResetNotifications];
      pendingWarningResetNotifications.clear();
      for (const key of notifications) {
        const separator = key.indexOf(":");
        const guildId = key.slice(0, separator);
        const memberId = key.slice(separator + 1);
        const activeCount = store[guildId]?.[memberId]?.filter((warning) => warning.status === "active").length ?? 0;
        if (activeCount === 0) {
          try { await warningResetNotifier(guildId, memberId); }
          catch (error) { console.error("Warning reset notification failed:", error); }
        }
      }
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
    const expiredChanged = removeExpiredWarnings(store, now);
    const warnings = (store[guildId] ??= {})[memberId] ??= [];
    const activeCount = warnings.filter((warning) => warning.status === "active").length;
    if (activeCount >= 9) return { result: 9, changed: expiredChanged };
    warnings.push({ issuedAt: now, moderatorId, reason: reason.slice(0, 1000), status: "active" });
    if (warnings.length > 100) warnings.splice(0, warnings.length - 100);
    return { result: activeCount + 1, changed: true };
  });
}

export function removeWarning(guildId: string, memberId: string) {
  return updateStore((store, now) => {
    const changed = removeExpiredWarnings(store, now);
    const warnings = store[guildId]?.[memberId];
    if (!warnings?.length) return { result: 0, changed };
    const index = warnings.findLastIndex((warning) => warning.status === "active");
    if (index < 0) return { result: 0, changed };
    warnings[index].status = "removed";
    const remaining = warnings.filter((warning) => warning.status === "active").length;
    if (remaining === 0) pendingWarningResetNotifications.add(`${guildId}:${memberId}`);
    return { result: remaining, changed: true };
  });
}

export async function getWarningCount(guildId: string, memberId: string): Promise<number> {
  return updateStore((store, now) => {
    const changed = removeExpiredWarnings(store, now);
    const count = store[guildId]?.[memberId]?.filter((warning) => warning.status === "active").length ?? 0;
    return { result: count, changed };
  });
}

export async function getWarningRecords(guildId: string, memberId: string): Promise<StoredWarning[]> {
  return updateStore((store, now) => {
    const changed = removeExpiredWarnings(store, now);
    const records = store[guildId]?.[memberId] ?? [];
    return { result: records.slice(-50).map((warning) => ({ ...warning })), changed };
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
    const warnings = store[guildId]?.[memberId];
    if (!warnings?.length) return { result: undefined, changed };
    let didClear = false;
    for (const warning of warnings) {
      if (warning.status === "active") {
        warning.status = "cleared";
        didClear = true;
      }
    }
    if (didClear) pendingWarningResetNotifications.add(`${guildId}:${memberId}`);
    return { result: undefined, changed: changed || didClear };
  });
}

export function expireWarnings() {
  return updateStore((store, now) => ({ result: undefined, changed: removeExpiredWarnings(store, now) }));
}
