import { randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { saveOAuthState } from "@/lib/session";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const clientId = process.env.DISCORD_CLIENT_ID;
  const redirectUri = process.env.DISCORD_REDIRECT_URI;
  if (!clientId || !redirectUri) return NextResponse.json({ error: "Discord OAuth is not configured yet. Add DISCORD_CLIENT_ID and DISCORD_REDIRECT_URI in the dashboard service." }, { status: 503 });
  const state = randomBytes(24).toString("base64url");
  await saveOAuthState(state);
  const url = new URL("https://discord.com/oauth2/authorize");
  url.searchParams.set("client_id", clientId);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("redirect_uri", redirectUri);
  url.searchParams.set("scope", "identify guilds");
  url.searchParams.set("state", state);
  return NextResponse.redirect(url);
}
