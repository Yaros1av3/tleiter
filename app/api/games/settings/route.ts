import { NextResponse } from "next/server";

import { getStaff } from "@/lib/bcStaff";
import { getSettings } from "@/lib/gamesServer";
import { getSupabaseAdmin } from "@/lib/supabaseAdmin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const staff = await getStaff(req);
  if (!staff) return NextResponse.json({ error: "auth" }, { status: 401 });
  return NextResponse.json({ settings: await getSettings(), isAdmin: staff.isAdmin });
}

/* Включить или скрыть игры: только админ */
export async function POST(req: Request) {
  const staff = await getStaff(req);
  if (!staff?.isAdmin) return NextResponse.json({ error: "forbidden" }, { status: 403 });
  const body = await req.json().catch(() => null);
  const key = String(body?.key ?? "");
  if (!["all", "quiz", "mafia", "draw"].includes(key)) return NextResponse.json({ error: "bad" }, { status: 400 });
  await getSupabaseAdmin().from("game_settings").upsert({ key, enabled: !!body.enabled });
  return NextResponse.json({ ok: true, settings: await getSettings() });
}