import { NextResponse } from "next/server";

import { getSupabaseAdmin } from "@/lib/supabaseAdmin";
import { getStaff } from "@/lib/bcStaff";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ICONS = ["star", "heart", "trophy", "flame", "shield", "crown", "sprout", "zap"];
const str = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");

/* Награды вручную: выдать и удалить. Выдавать может любой служитель, удалять — админ или тот, кто выдал. */
export async function POST(req: Request) {
  const staff = await getStaff(req);
  if (!staff) return NextResponse.json({ error: "auth" }, { status: 401 });

  const body = await req.json().catch(() => null);
  if (!body?.action) return NextResponse.json({ error: "bad" }, { status: 400 });

  const sb = getSupabaseAdmin();

  if (body.action === "give") {
    const pid = Number(body.participant_id);
    const titleRu = str(body.title_ru, 80);
    const titleDe = str(body.title_de, 80);

    if (!pid || (!titleRu && !titleDe)) return NextResponse.json({ error: "bad" }, { status: 400 });

    const { data: p } = await sb.from("bc_participants").select("id").eq("id", pid).maybeSingle();
    if (!p) return NextResponse.json({ error: "notfound" }, { status: 404 });

    let giverName: string | null = null;
    if (staff.memberId) {
      const { data: m } = await sb
        .from("team_members")
        .select("first_name, last_name")
        .eq("id", staff.memberId)
        .maybeSingle();
      if (m) giverName = `${m.first_name} ${m.last_name}`.trim();
    }

    const icon = ICONS.includes(String(body.icon)) ? String(body.icon) : "star";

    const { error } = await sb.from("teen_awards").insert({
      participant_id: pid,
      title_ru: titleRu || titleDe,
      title_de: titleDe || titleRu,
      note: str(body.note, 300) || null,
      icon,
      given_by: staff.userId,
      given_by_name: giverName,
    });

    if (error) {
      console.error("award give:", error.message);
      return NextResponse.json({ error: "db" }, { status: 500 });
    }

    return NextResponse.json({ ok: true });
  }

  if (body.action === "delete") {
    const id = Number(body.id);
    const { data: award } = await sb.from("teen_awards").select("id, given_by").eq("id", id).maybeSingle();
    if (!award) return NextResponse.json({ error: "notfound" }, { status: 404 });

    if (!staff.isAdmin && award.given_by !== staff.userId) {
      return NextResponse.json({ error: "forbidden" }, { status: 403 });
    }

    const { error } = await sb.from("teen_awards").delete().eq("id", id);
    if (error) return NextResponse.json({ error: "db" }, { status: 500 });

    return NextResponse.json({ ok: true });
  }

  return NextResponse.json({ error: "bad" }, { status: 400 });
}