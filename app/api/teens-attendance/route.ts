import { NextResponse } from "next/server";

import { getSupabaseAdmin } from "@/lib/supabaseAdmin";
import { getStaff } from "@/lib/bcStaff";
import { berlinToday } from "@/lib/teensProgress";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const norm = (v: unknown) => String(v ?? "").trim().toLowerCase();

/*
 * Журнал посещаемости. Отмечать можно только подростков, у которых есть кабинет
 * (bc_participants), и только уроки, которые уже начались (сегодня и раньше).
 */
export async function GET(req: Request) {
  const staff = await getStaff(req);
  if (!staff) return NextResponse.json({ error: "auth" }, { status: 401 });

  const sb = getSupabaseAdmin();
  const today = berlinToday();
  const from = new Date(Date.now() - 70 * 86400000).toISOString().slice(0, 10);

  const { data: lessonRows } = await sb
    .from("schedule_entries")
    .select("id, schedule_date, service_time, title_de, title_ru")
    .eq("entry_type", "lesson")
    .gte("schedule_date", from)
    .lte("schedule_date", today)
    .order("schedule_date", { ascending: false })
    .order("service_time", { ascending: false })
    .limit(40);

  const lessons = (lessonRows ?? []).map((l) => ({
    id: Number(l.id),
    date: String(l.schedule_date),
    service: String(l.service_time ?? "").slice(0, 5),
    title_de: (l.title_de as string | null) ?? null,
    title_ru: (l.title_ru as string | null) ?? null,
  }));

  if (lessons.length === 0) {
    return NextResponse.json({ lessons: [], entry: null, participants: [], counts: {} });
  }

  const wanted = Number(new URL(req.url).searchParams.get("entry"));
  const entry = lessons.find((l) => l.id === wanted) ?? lessons[0];

  const { data: partRows } = await sb
    .from("bc_participants")
    .select("id, teen_id, first_name, last_name, nickname, avatar_url, status, is_guest")
    .eq("status", "active")
    .eq("is_guest", false)
    .order("first_name");

  const [{ data: marks }, { data: rsvps }, { data: countRows }] = await Promise.all([
    sb.from("lesson_attendance").select("participant_id").eq("schedule_entry_id", entry.id),
    sb.from("lesson_rsvp").select("teen_id, first_name, last_name").eq("schedule_entry_id", entry.id),
    sb
      .from("lesson_attendance")
      .select("schedule_entry_id")
      .in("schedule_entry_id", lessons.map((l) => l.id))
      .limit(5000),
  ]);

  const marked = new Set((marks ?? []).map((m) => Number(m.participant_id)));
  const rsvpTeens = new Set((rsvps ?? []).filter((r) => r.teen_id != null).map((r) => Number(r.teen_id)));
  const rsvpNames = new Set((rsvps ?? []).map((r) => `${norm(r.first_name)}|${norm(r.last_name)}`));

  const counts: Record<number, number> = {};
  for (const row of countRows ?? []) {
    const k = Number(row.schedule_entry_id);
    counts[k] = (counts[k] ?? 0) + 1;
  }

  const participants = (partRows ?? []).map((p) => ({
    id: Number(p.id),
    first_name: String(p.first_name ?? ""),
    last_name: String(p.last_name ?? ""),
    nickname: String(p.nickname ?? ""),
    avatar_url: (p.avatar_url as string | null) ?? null,
    present: marked.has(Number(p.id)),
    rsvp:
      (p.teen_id != null && rsvpTeens.has(Number(p.teen_id))) ||
      rsvpNames.has(`${norm(p.first_name)}|${norm(p.last_name)}`),
  }));

  return NextResponse.json(
    { lessons, entry, participants, counts },
    { headers: { "Cache-Control": "no-store" } },
  );
}

export async function POST(req: Request) {
  const staff = await getStaff(req);
  if (!staff) return NextResponse.json({ error: "auth" }, { status: 401 });

  const body = (await req.json().catch(() => null)) as {
    entry_id?: number;
    participant_ids?: number[];
    present?: boolean;
  } | null;

  const entryId = Number(body?.entry_id);
  const ids = Array.from(new Set((body?.participant_ids ?? []).map(Number).filter(Boolean))).slice(0, 300);

  if (!body || !entryId || ids.length === 0) {
    return NextResponse.json({ error: "bad" }, { status: 400 });
  }

  const sb = getSupabaseAdmin();

  const { data: entry } = await sb
    .from("schedule_entries")
    .select("id, schedule_date, entry_type")
    .eq("id", entryId)
    .maybeSingle();

  if (!entry || entry.entry_type !== "lesson") {
    return NextResponse.json({ error: "notfound" }, { status: 404 });
  }

  if (String(entry.schedule_date) > berlinToday()) {
    return NextResponse.json({ error: "future" }, { status: 400 });
  }

  /* только подростки с кабинетом */
  const { data: valid } = await sb.from("bc_participants").select("id").in("id", ids).eq("is_guest", false);
  const validIds = (valid ?? []).map((v) => Number(v.id));

  if (validIds.length === 0) return NextResponse.json({ error: "notfound" }, { status: 404 });

  if (body.present === false) {
    const { error } = await sb
      .from("lesson_attendance")
      .delete()
      .eq("schedule_entry_id", entryId)
      .in("participant_id", validIds);
    if (error) return NextResponse.json({ error: "db" }, { status: 500 });
    return NextResponse.json({ ok: true });
  }

  const { error } = await sb.from("lesson_attendance").upsert(
    validIds.map((pid) => ({ schedule_entry_id: entryId, participant_id: pid, marked_by: staff.userId })),
    { onConflict: "schedule_entry_id,participant_id", ignoreDuplicates: true },
  );

  if (error) {
    console.error("attendance upsert:", error.message);
    return NextResponse.json({ error: "db" }, { status: 500 });
  }

  return NextResponse.json({ ok: true });
}