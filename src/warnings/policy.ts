export const MAX_WARNINGS = 9;
export const WARNINGS_PER_TIMEOUT = 3;
export const WARNING_WINDOW_MS = 4 * 24 * 60 * 60 * 1000;
export const WARNING_TIMEOUT_MS = 30 * 60 * 1000;

export type WarningAction = "timeout" | "ban" | null;

export function getWarningAction(count: number): WarningAction {
  if (!Number.isInteger(count) || count < 1) return null;
  if (count >= MAX_WARNINGS) return "ban";
  if (count % WARNINGS_PER_TIMEOUT === 0) return "timeout";
  return null;
}
