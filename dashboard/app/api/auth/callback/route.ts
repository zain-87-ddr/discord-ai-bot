import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { encryptSession, readOAuthState, SESSION_COOKIE, STATE_COOKIE, COOKIE_OPTIONS } from "@/lib/session";

export const runtime = "nodejs";

function publicOrigin(request: Request): string {
  const headers = request.headers;
  const forwardedHost = headers.get("x-forwarded-host")?.split(",")[0]?.trim();
  const host = forwardedHost || headers.get("host") || new URL(request.url).host;
  const forwardedProto = headers.get("x-forwarded-proto")?.split(",")[0]?.trim();
  const protocol = forwardedProto || (host.includes("localhost") ? "http" : "https");
  return `${protocol}://${host}`;
}

function redirectToDashboard(request: Request, auth?: string) {
  const destination = new URL("/", publicOrigin(request));
  if (auth) destination.searchParams.set("auth", auth);
  const response = NextResponse.redirect(destination);
  response.cookies.set(STATE_COOKIE, "", { ...COOKIE_OPTIONS, maxAge: 0 });
  return response;
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  const oauthError = url.searchParams.get("error");

  if (oauthError) return redirectToDashboard(request, "cancelled");
  const savedState = await readOAuthState();
  const validState = Boolean(savedState && state && savedState.length === state.length && Buffer.from(savedState).equals(Buffer.from(state)));
  if (!code || !validState) return redirectToDashboard(request, "invalid_state");

  const clientId = process.env.DISCORD_CLIENT_ID?.trim();
  const clientSecret = process.env.DISCORD_CLIENT_SECRET?.trim();
  const redirectUri = process.env.DISCORD_REDIRECT_URI?.trim();
  if (!clientId || !clientSecret || !redirectUri || !process.env.DASHBOARD_SESSION_SECRET) {
    return redirectToDashboard(request, "not_configured");
  }

  try {
    const tokenResponse = await fetch("https://discord.com/api/oauth2/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ client_id: clientId, client_secret: clientSecret, grant_type: "authorization_code", code, redirect_uri: redirectUri }),
      cache: "no-store",
    });
    if (!tokenResponse.ok) return redirectToDashboard(request, "token_failed");
    const token = await tokenResponse.json() as { access_token: string; expires_in: number; token_type: string };
    const userResponse = await fetch("https://discord.com/api/users/@me", { headers: { Authorization: `Bearer ${token.access_token}` }, cache: "no-store" });
    if (!userResponse.ok) return redirectToDashboard(request, "user_failed");
    const user = await userResponse.json() as { id: string; username: string; global_name?: string | null; avatar?: string | null };
    const session = { user, accessToken: token.access_token, expiresAt: Date.now() + Math.max(0, token.expires_in - 60) * 1000 };
    const response = redirectToDashboard(request);
    response.cookies.set(SESSION_COOKIE, encryptSession(session), {
      ...COOKIE_OPTIONS,
      maxAge: Math.max(0, Math.floor((session.expiresAt - Date.now()) / 1000)),
    });
    return response;
  } catch {
    return redirectToDashboard(request, "callback_failed");
  }
}
