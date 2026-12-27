import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";
import { cookies } from "next/headers";

export type DashboardSession = {
  user: { id: string; username: string; global_name?: string | null; avatar?: string | null };
  accessToken: string;
  expiresAt: number;
};

export const SESSION_COOKIE = "discord_dashboard_session";
export const STATE_COOKIE = "discord_oauth_state";
export const COOKIE_OPTIONS = { httpOnly: true, secure: true, sameSite: "lax" as const, path: "/" as const };

const secret = () => {
  const value = process.env.DASHBOARD_SESSION_SECRET;
  if (!value || value.length < 32) throw new Error("DASHBOARD_SESSION_SECRET must be set to a random value of at least 32 characters.");
  return createHash("sha256").update(value).digest();
};

export function encryptSession(session: DashboardSession): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", secret(), iv);
  const encrypted = Buffer.concat([cipher.update(JSON.stringify(session), "utf8"), cipher.final()]);
  return [iv.toString("base64url"), cipher.getAuthTag().toString("base64url"), encrypted.toString("base64url")].join(".");
}

export function decryptSession(value: string): DashboardSession | null {
  try {
    const [ivText, tagText, dataText] = value.split(".");
    if (!ivText || !tagText || !dataText) return null;
    const decipher = createDecipheriv("aes-256-gcm", secret(), Buffer.from(ivText, "base64url"));
    decipher.setAuthTag(Buffer.from(tagText, "base64url"));
    const decrypted = Buffer.concat([decipher.update(Buffer.from(dataText, "base64url")), decipher.final()]);
    const session = JSON.parse(decrypted.toString("utf8")) as DashboardSession;
    if (!session.expiresAt || session.expiresAt < Date.now()) return null;
    return session;
  } catch { return null; }
}

export async function getDashboardSession(): Promise<DashboardSession | null> {
  const jar = await cookies();
  const value = jar.get(SESSION_COOKIE)?.value;
  return value ? decryptSession(value) : null;
}

export async function saveDashboardSession(session: DashboardSession) {
  const jar = await cookies();
  jar.set(SESSION_COOKIE, encryptSession(session), { ...COOKIE_OPTIONS, maxAge: Math.max(0, Math.floor((session.expiresAt - Date.now()) / 1000)) });
}

export async function clearDashboardSession() {
  const jar = await cookies();
  jar.set(SESSION_COOKIE, "", { ...COOKIE_OPTIONS, maxAge: 0 });
}

export async function readOAuthState(): Promise<string | undefined> {
  const jar = await cookies();
  return jar.get(STATE_COOKIE)?.value;
}
