import { NextResponse } from "next/server";

import { getSupabaseAdmin } from "@/lib/supabaseAdmin";
import { getStaff } from "@/lib/bcStaff";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/* Служитель решает, уважительная ли причина: excused (серия сохраняется) / declined / pending */
export async function POST(req: Request) {
  const staff = await getStaff(req);
  if (!staff) return NextResponse.json({ error: "auth" }, { status: 401 });

  const body = (await req.json().catch(() => null)) as { id?: number; status?: string } | null;
  const id = Number(body?.id);

  if (!body || !id || !["excused", "declined", "pending"].includes(String(body.status))) {
    return NextResponse.json({ error: "bad" }, { status: 400 });
  }

  const sb = getSupabaseAdmin();
  const { error } = await sb
    .from("lesson_absence")
    .update({ status: body.status, decided_by: body.status === "pending" ? null : staff.userId })
    .eq("id", id);

  if (error) return NextResponse.json({ error: "db" }, { status: 500 });

  return NextResponse.json({ ok: true });
}