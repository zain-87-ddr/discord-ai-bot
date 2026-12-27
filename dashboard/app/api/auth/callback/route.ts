import { NextResponse } from "next/server";
import { consumeOAuthState, saveDashboardSession } from "@/lib/session";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  const oauthError = url.searchParams.get("error");
  if (oauthError) return NextResponse.redirect(new URL("/?auth=cancelled", request.url));
  if (!code || !state || !(await consumeOAuthState(state))) return NextResponse.redirect(new URL("/?auth=invalid_state", request.url));

  const clientId = process.env.DISCORD_CLIENT_ID;
  const clientSecret = process.env.DISCORD_CLIENT_SECRET;
  const redirectUri = process.env.DISCORD_REDIRECT_URI;
  if (!clientId || !clientSecret || !redirectUri || !process.env.DASHBOARD_SESSION_SECRET) {
    return NextResponse.redirect(new URL("/?auth=not_configured", request.url));
  }

  try {
    const tokenResponse = await fetch("https://discord.com/api/oauth2/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ client_id: clientId, client_secret: clientSecret, grant_type: "authorization_code", code, redirect_uri: redirectUri }),
      cache: "no-store",
    });
    if (!tokenResponse.ok) return NextResponse.redirect(new URL("/?auth=token_failed", request.url));
    const token = await tokenResponse.json() as { access_token: string; expires_in: number; token_type: string };
    const userResponse = await fetch("https://discord.com/api/users/@me", { headers: { Authorization: `Bearer ${token.access_token}` }, cache: "no-store" });
    if (!userResponse.ok) return NextResponse.redirect(new URL("/?auth=user_failed", request.url));
    const user = await userResponse.json() as { id: string; username: string; global_name?: string | null; avatar?: string | null };
    await saveDashboardSession({ user, accessToken: token.access_token, expiresAt: Date.now() + Math.max(0, token.expires_in - 60) * 1000 });
    return NextResponse.redirect(new URL("/", request.url));
  } catch {
    return NextResponse.redirect(new URL("/?auth=callback_failed", request.url));
  }
}
