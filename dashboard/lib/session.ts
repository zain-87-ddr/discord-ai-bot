import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";
import { cookies } from "next/headers";

export type DashboardSession = {
  user: { id: string; username: string; global_name?: string | null; avatar?: string | null };
  accessToken: string;
  expiresAt: number;
};

const COOKIE_NAME = "discord_dashboard_session";
const STATE_COOKIE = "discord_oauth_state";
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
  const value = jar.get(COOKIE_NAME)?.value;
  return value ? decryptSession(value) : null;
}

export async function saveDashboardSession(session: DashboardSession) {
  const jar = await cookies();
  jar.set(COOKIE_NAME, encryptSession(session), { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: Math.max(0, Math.floor((session.expiresAt - Date.now()) / 1000)) });
}

export async function clearDashboardSession() {
  const jar = await cookies();
  jar.set(COOKIE_NAME, "", { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: 0 });
}

export async function saveOAuthState(state: string) {
  const jar = await cookies();
  jar.set(STATE_COOKIE, state, { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: 600 });
}

export async function consumeOAuthState(state: string): Promise<boolean> {
  const jar = await cookies();
  const saved = jar.get(STATE_COOKIE)?.value;
  jar.set(STATE_COOKIE, "", { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: 0 });
  return Boolean(saved && state && saved.length === state.length && Buffer.from(saved).equals(Buffer.from(state)));
}
