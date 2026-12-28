import { NextResponse } from "next/server";
import { getDashboardSession } from "@/lib/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const session = await getDashboardSession();
  if (!session) {
    return NextResponse.json({ error: "Sign in with Discord first." }, { status: 401 });
  }

  const baseUrl = process.env.BOT_API_URL?.trim();
  if (!baseUrl) {
    return NextResponse.json({ error: "BOT_API_URL is not configured on the dashboard host." }, { status: 503 });
  }

  try {
    const target = new URL("/health", baseUrl);
    const upstream = await fetch(target, { cache: "no-store", signal: AbortSignal.timeout(8000) });
    const data = await upstream.json().catch(() => null) as { ok?: boolean; botReady?: boolean; botUser?: string | null } | null;

    if (!upstream.ok || !data?.ok || !data.botReady) {
      return NextResponse.json(
        { connected: false, error: data?.ok ? "Bot API is reachable, but the Discord bot is not ready." : "Bot API health check failed." },
        { status: 503 },
      );
    }

    return NextResponse.json({ connected: true, botReady: true, botUser: data.botUser ?? null }, {
      headers: { "Cache-Control": "no-store" },
    });
  } catch {
    return NextResponse.json({ connected: false, error: "Could not reach the bot API. Check BOT_API_URL and the bot service." }, { status: 502 });
  }
}
