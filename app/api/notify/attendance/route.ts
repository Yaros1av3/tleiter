import { NextRequest, NextResponse } from "next/server";

import { getSupabaseAdmin } from "@/lib/supabaseAdmin";
import { berlinToday, configurePush, sendToUsers } from "@/lib/pushServer";
import { berlinNowHm, lessonStarted } from "@/lib/lessonTime";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

/*
 * Напоминание служителям: «отметьте, кто был на уроке».
 * Запускается каждые 15 минут (pg_cron, только с секретом NOTIFY_SECRET).
 * Каждому, кто назначен на сегодняшний урок, push приходит один раз, когда урок начался,
 * если на уроке ещё никого не отметили.
 */
export async function POST(request: NextRequest) {
  const secret = process.env.NOTIFY_SECRET;
  const given = request.headers.get("x-notify-secret");

  if (!secret || !given || given !== secret) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  if (!configurePush()) {
    return NextResponse.json({ error: "VAPID not configured" }, { status: 500 });
  }

  const sb = getSupabaseAdmin();
  const today = berlinToday();
  const nowHm = berlinNowHm();

  const { data: rows } = await sb
    .from("schedule_entries")
    .select("id, schedule_date, service_time")
    .eq("entry_type", "lesson")
    .eq("schedule_date", today);

  const started = (rows ?? []).filter((l) =>
    lessonStarted(String(l.schedule_date), String(l.service_time ?? ""), today, nowHm),
  );

  if (started.length === 0) return NextResponse.json({ sent: 0 });

  const { count } = await sb
    .from("bc_participants")
    .select("id", { count: "exact", head: true })
    .eq("status", "active")
    .eq("is_guest", false);

  if (!count) return NextResponse.json({ sent: 0, skipped: "no teens with cabinet" });

  const ids = started.map((l) => Number(l.id));

  const [{ data: marks }, { data: links }, { data: sentRows }] = await Promise.all([
    sb.from("lesson_attendance").select("schedule_entry_id").in("schedule_entry_id", ids),
    sb.from("schedule_entry_members").select("schedule_entry_id, team_member_id").in("schedule_entry_id", ids),
    sb.from("notify_attendance").select("entry_id, member_id").in("entry_id", ids),
  ]);

  const marked = new Set((marks ?? []).map((m) => Number(m.schedule_entry_id)));

  const { data: noneRows } = await sb.from("lesson_attendance_done").select("schedule_entry_id").in("schedule_entry_id", ids);
  for (const r of noneRows ?? []) marked.add(Number(r.schedule_entry_id));
  const already = new Set((sentRows ?? []).map((r) => `${r.entry_id}|${r.member_id}`));

  const todo = (links ?? []).filter(
    (l) => !marked.has(Number(l.schedule_entry_id)) && !already.has(`${l.schedule_entry_id}|${l.team_member_id}`),
  );

  if (todo.length === 0) return NextResponse.json({ sent: 0 });

  const memberIds = Array.from(new Set(todo.map((l) => Number(l.team_member_id))));
  const { data: members } = await sb.from("team_members").select("id, user_id, first_name").in("id", memberIds);
  const userOf = new Map<number, { userId: string; first: string }>();
  for (const m of members ?? []) {
    if (m.user_id) userOf.set(Number(m.id), { userId: m.user_id as string, first: String(m.first_name ?? "") });
  }

  const serviceOf = new Map(started.map((l) => [Number(l.id), String(l.service_time ?? "").slice(0, 5)]));

  /* сначала журнал, чтобы повторный запуск не продублировал push */
  await sb
    .from("notify_attendance")
    .upsert(
      todo.map((l) => ({ entry_id: Number(l.schedule_entry_id), member_id: Number(l.team_member_id) })),
      { onConflict: "entry_id,member_id", ignoreDuplicates: true },
    );

  let sent = 0;

  for (const l of todo) {
    const u = userOf.get(Number(l.team_member_id));
    if (!u) continue;

    try {
      sent += await sendToUsers(sb, [u.userId], {
        title: "TLight — отметьте, кто был",
        body: `${u.first ? u.first + ", у" : "У"}рок ${serviceOf.get(Number(l.schedule_entry_id)) ?? ""} начался. Отметьте подростков, которые пришли.`,
        url: `/rsvp?entry=${l.schedule_entry_id}`,
        tag: `attendance-${l.schedule_entry_id}-${u.userId.slice(0, 8)}`,
      });
    } catch (err) {
      console.error("attendance push error:", err);
    }
  }

  return NextResponse.json({ sent });
}