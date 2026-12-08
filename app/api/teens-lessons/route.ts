import { NextResponse } from "next/server";

import { getSupabaseAdmin } from "@/lib/supabaseAdmin";
import { getStaff } from "@/lib/bcStaff";
import { berlinToday } from "@/lib/teensProgress";
import { berlinNowHm, lessonStarted } from "@/lib/lessonTime";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const norm = (v: unknown) => String(v ?? "").trim().toLowerCase();

function addDays(date: string, days: number) {
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/*
 * Всё для вкладки «Уроки»: уроки (прошедшие и ближайшие), кто служит, кто записался,
 * кто отмечен служителем как «был» и какие уроки ещё ждут отметки.
 */
export async function GET(req: Request) {
  const staff = await getStaff(req);
  if (!staff) return NextResponse.json({ error: "auth" }, { status: 401 });

  const sb = getSupabaseAdmin();
  const today = berlinToday();
  const nowHm = berlinNowHm();

  const { data: rows } = await sb
    .from("schedule_entries")
    .select(
      "id, schedule_date, service_time, title_de, title_ru, teen_title_de, teen_title_ru, teen_text_de, teen_text_ru",
    )
    .eq("entry_type", "lesson")
    .gte("schedule_date", addDays(today, -21))
    .lte("schedule_date", addDays(today, 28))
    .order("schedule_date", { ascending: true })
    .order("service_time", { ascending: true })
    .limit(60);

  const entries = rows ?? [];
  const ids = entries.map((e) => Number(e.id));

  const { data: partRows } = await sb
    .from("bc_participants")
    .select("id, teen_id, first_name, last_name, nickname, avatar_url, service")
    .eq("status", "active")
    .eq("is_guest", false)
    .order("first_name");

  const participants = (partRows ?? []).map((p) => ({
    id: Number(p.id),
    teen_id: p.teen_id == null ? null : Number(p.teen_id),
    first_name: String(p.first_name ?? ""),
    last_name: String(p.last_name ?? ""),
    nickname: String(p.nickname ?? ""),
    avatar_url: (p.avatar_url as string | null) ?? null,
    service: p.service === "10:00" || p.service === "12:30" ? (p.service as string) : null,
  }));

  if (ids.length === 0) {
    return NextResponse.json({ me: { isAdmin: staff.isAdmin, memberId: staff.memberId }, today, lessons: [], participants });
  }

  const [{ data: rsvpRows }, { data: markRows }, { data: linkRows }, { data: absRows }] = await Promise.all([
    sb.from("lesson_rsvp").select("id, schedule_entry_id, first_name, last_name, teen_id").in("schedule_entry_id", ids),
    sb.from("lesson_attendance").select("schedule_entry_id, participant_id, marked_by").in("schedule_entry_id", ids),
    sb.from("schedule_entry_members").select("schedule_entry_id, team_member_id").in("schedule_entry_id", ids),
    sb.from("lesson_absence").select("id, schedule_entry_id, participant_id, reason, status").in("schedule_entry_id", ids),
  ]);

  const { data: doneRows } = await sb
    .from("lesson_attendance_done")
    .select("schedule_entry_id")
    .in("schedule_entry_id", ids);
  const noneSet = new Set((doneRows ?? []).map((r) => Number(r.schedule_entry_id)));

  const memberIds = Array.from(new Set((linkRows ?? []).map((l) => Number(l.team_member_id))));
  const names = new Map<number, string>();
  if (memberIds.length > 0) {
    const { data: members } = await sb.from("team_members").select("id, first_name, last_name").in("id", memberIds);
    for (const m of members ?? []) names.set(Number(m.id), `${m.first_name} ${m.last_name}`.trim());
  }

  const byTeenId = new Map<number, number>();
  const byName = new Map<string, number>();
  for (const p of participants) {
    if (p.teen_id != null) byTeenId.set(p.teen_id, p.id);
    byName.set(`${norm(p.first_name)}|${norm(p.last_name)}`, p.id);
  }

  const lessons = entries.map((e) => {
    const id = Number(e.id);
    const date = String(e.schedule_date);
    const service = String(e.service_time ?? "").slice(0, 5);

    const rsvp = (rsvpRows ?? [])
      .filter((r) => Number(r.schedule_entry_id) === id)
      .map((r) => ({
        id: Number(r.id),
        first_name: String(r.first_name ?? ""),
        last_name: String(r.last_name ?? ""),
        teen_id: r.teen_id == null ? null : Number(r.teen_id),
        participant_id:
          (r.teen_id != null ? byTeenId.get(Number(r.teen_id)) : undefined) ??
          byName.get(`${norm(r.first_name)}|${norm(r.last_name)}`) ??
          null,
      }));

    const marked = (markRows ?? []).filter((m) => Number(m.schedule_entry_id) === id).map((m) => Number(m.participant_id));
    const selfMarked = (markRows ?? [])
      .filter((m) => Number(m.schedule_entry_id) === id && m.marked_by == null)
      .map((m) => Number(m.participant_id));
    const absences = (absRows ?? [])
      .filter((a) => Number(a.schedule_entry_id) === id)
      .map((a) => ({
        id: Number(a.id),
        participant_id: Number(a.participant_id),
        reason: (a.reason as string | null) ?? null,
        status: String(a.status),
      }));
    const links = (linkRows ?? []).filter((l) => Number(l.schedule_entry_id) === id).map((l) => Number(l.team_member_id));
    const started = lessonStarted(date, service, today, nowHm);

    return {
      id,
      date,
      service,
      title_de: (e.title_de as string | null) ?? null,
      title_ru: (e.title_ru as string | null) ?? null,
      teen_title_de: (e.teen_title_de as string | null) ?? null,
      teen_title_ru: (e.teen_title_ru as string | null) ?? null,
      teen_text_de: (e.teen_text_de as string | null) ?? null,
      teen_text_ru: (e.teen_text_ru as string | null) ?? null,
      serving: links.map((m) => names.get(m)).filter((n): n is string => Boolean(n)),
      mine: staff.memberId != null && links.includes(staff.memberId),
      rsvp,
      marked,
      selfMarked,
      absences,
      none: noneSet.has(id),
      started,
      needs_mark: started && marked.length === 0 && !noneSet.has(id) && participants.length > 0 && date >= addDays(today, -14),
    };
  });

  return NextResponse.json(
    { me: { isAdmin: staff.isAdmin, memberId: staff.memberId }, today, lessons, participants },
    { headers: { "Cache-Control": "no-store" } },
  );
}