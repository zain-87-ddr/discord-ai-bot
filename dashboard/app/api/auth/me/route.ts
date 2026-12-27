import { NextResponse } from "next/server";
import { getDashboardSession } from "@/lib/session";

export const runtime = "nodejs";

export async function GET() {
  try {
    const session = await getDashboardSession();
    return NextResponse.json({ user: session?.user ?? null });
  } catch {
    return NextResponse.json({ user: null, error: "Dashboard session is not configured." }, { status: 503 });
  }
}
