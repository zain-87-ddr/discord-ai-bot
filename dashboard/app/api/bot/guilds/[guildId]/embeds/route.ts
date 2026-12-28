import { NextResponse } from "next/server";
import { getDashboardSession } from "@/lib/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Context = { params: Promise<{ guildId: string }> };

async function proxy(request: Request, context: Context) {
  const session = await getDashboardSession();
  if (!session) return NextResponse.json({ error: "Sign in with Discord first." }, { status: 401 });

  const { guildId } = await context.params;
  if (!/^\\d{17,20}$/.test(guildId)) {
    return NextResponse.json({ error: "Invalid server ID." }, { status: 400 });
  }

  try {
    const membership = await fetch("https://discord.com/api/users/@me/guilds", {
      headers: { Authorization: `Bearer ${session.accessToken}` },
      cache: "no-store",
    });
    if (!membership.ok) {
      return NextResponse.json({ error: "Could not verify Discord permissions." }, { status: 502 });
    }
    const guilds = await membership.json() as Array<{ id: string; owner: boolean; permissions: string }>;
    const guild = guilds.find(item => item.id === guildId);
    if (!guild || (!guild.owner && (BigInt(guild.permissions) & 0x20n) !== 0x20n)) {
      return NextResponse.json({ error: "You need Manage Server permission for this server." }, { status: 403 });
    }

    const baseUrl = process.env.BOT_API_URL?.trim();
    const secret = process.env.BOT_API_SECRET?.trim();
    if (!baseUrl || !secret) {
      return NextResponse.json({ error: "Bot API connection is not configured on the dashboard host." }, { status: 503 });
    }

    const target = new URL(`/api/guilds/${guildId}/embeds`, baseUrl);
    if (request.method === "GET") {
      const template = new URL(request.url).searchParams.get("template");
      if (template) target.searchParams.set("template", template);
    }

    const init: RequestInit = {
      method: request.method,
      headers: { Authorization: `Bearer ${secret}`, "Content-Type": "application/json" },
      cache: "no-store",
      signal: AbortSignal.timeout(15000),
    };
    if (request.method === "PUT") init.body = await request.text();

    const upstream = await fetch(target, init);
    const data = await upstream.json().catch(() => ({ error: "Invalid response from bot API." }));
    return NextResponse.json(data, {
      status: upstream.status,
      headers: { "Cache-Control": "no-store" },
    });
  } catch {
    return NextResponse.json({ error: "Could not reach the bot embed API." }, { status: 502 });
  }
}
export async function GET(request: Request, context: Context) {
  return proxy(request, context);
}

export async function PUT(request: Request, context: Context) {
  return proxy(request, context);
}
