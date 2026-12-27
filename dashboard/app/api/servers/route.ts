import { NextResponse } from "next/server";
import { getDashboardSession } from "@/lib/session";

export const runtime = "nodejs";

type DiscordGuild = { id: string; name: string; icon: string | null; owner: boolean; permissions: string };

export async function GET() {
  const session = await getDashboardSession();
  if (!session) return NextResponse.json({ error: "Sign in with Discord first." }, { status: 401 });
  try {
    const response = await fetch("https://discord.com/api/users/@me/guilds", { headers: { Authorization: `Bearer ${session.accessToken}` }, cache: "no-store" });
    if (response.status === 401) return NextResponse.json({ error: "Your Discord session expired. Sign in again." }, { status: 401 });
    if (!response.ok) return NextResponse.json({ error: "Discord could not return your server list." }, { status: 502 });
    const guilds = await response.json() as DiscordGuild[];
    const manageable = guilds.filter(guild => guild.owner || (BigInt(guild.permissions) & 0x20n) === 0x20n);
    return NextResponse.json({ servers: manageable.map(({ id, name, icon, owner }) => ({ id, name, icon, owner })) });
  } catch {
    return NextResponse.json({ error: "Could not load Discord servers." }, { status: 502 });
  }
}
