import { NextResponse } from "next/server";

import { getSupabaseAdmin } from "@/lib/supabaseAdmin";
import { getStaff } from "@/lib/bcStaff";
import { pushToTeens } from "@/lib/teenNotify";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const clean = (v: unknown, max: number) => String(v ?? "").replace(/[ \t]+/g, " ").trim().slice(0, max);

/* Рассылка всем подросткам с кабинетом: запись в кабинете + push */
export async function POST(req: Request) {
  const staff = await getStaff(req);
  if (!staff) return NextResponse.json({ error: "auth" }, { status: 401 });

  const body = (await req.json().catch(() => null)) as { title?: string; body?: string } | null;
  const title = clean(body?.title, 80);
  const text = clean(body?.body, 1500);

  if (!title || !text) return NextResponse.json({ error: "bad" }, { status: 400 });

  const sb = getSupabaseAdmin();
  const { error } = await sb.from("teen_announcements").insert({ title, body: text });

  if (error) {
    console.error("teens-broadcast:", error.message);
    return NextResponse.json({ error: "db" }, { status: 500 });
  }

  let pushed = 0;
  try {
    const short = text.length > 120 ? text.slice(0, 117) + "..." : text;
    pushed = await pushToTeens(null, { ru: { title, body: short }, de: { title, body: short } }, "teen-news");
  } catch (e) {
    console.error("teens-broadcast push:", e);
  }

  return NextResponse.json({ ok: true, pushed });
}