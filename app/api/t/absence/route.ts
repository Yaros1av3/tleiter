import { NextRequest, NextResponse } from "next/server";

import { getSupabaseAdmin } from "@/lib/supabaseAdmin";
import { getParticipant } from "@/lib/bcAuth";
import { berlinToday } from "@/lib/pushServer";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function addDays(date: string, days: number) {
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/* Подросток пишет, почему не сможет (не смог) прийти. Решает служитель. */
export async function POST(request: NextRequest) {
  const body = (await request.json().catch(() => null)) as {
    entry_id?: number;
    reason?: string;
    remove?: boolean;
  } | null;
  const entryId = Number(body?.entry_id);

  if (!body || !entryId) return NextResponse.json({ error: "bad_request" }, { status: 400 });

  const p = await getParticipant();
  if (!p) return NextResponse.json({ error: "auth" }, { status: 401 });

  const sb = getSupabaseAdmin();
  const today = berlinToday();

  const { data: entry } = await sb
    .from("schedule_entries")
    .select("id, schedule_date, entry_type")
    .eq("id", entryId)
    .maybeSingle();

  if (!entry || entry.entry_type !== "lesson" || String(entry.schedule_date) < addDays(today, -28)) {
    return NextResponse.json({ error: "not_found" }, { status: 404 });
  }

  if (body.remove) {
    await sb
      .from("lesson_absence")
      .delete()
      .eq("schedule_entry_id", entryId)
      .eq("participant_id", p.id)
      .neq("status", "excused");
    return NextResponse.json({ ok: true });
  }

  const reason = String(body.reason ?? "").trim().slice(0, 400) || null;

  const { error } = await sb.from("lesson_absence").upsert(
    { schedule_entry_id: entryId, participant_id: p.id, reason, status: "pending", decided_by: null },
    { onConflict: "schedule_entry_id,participant_id" },
  );

  if (error) {
    console.error("absence upsert:", error.message);
    return NextResponse.json({ error: "server" }, { status: 500 });
  }

  /* «не смогу» снимает запись «я буду» */
  const { data: rows } = await sb
    .from("lesson_rsvp")
    .select("id, first_name, last_name, teen_id")
    .eq("schedule_entry_id", entryId);

  const mine = (rows ?? []).filter(
    (row) =>
      (p.teen_id && row.teen_id === p.teen_id) ||
      (String(row.first_name).toLowerCase() === p.first_name.toLowerCase() &&
        String(row.last_name).toLowerCase() === p.last_name.toLowerCase()),
  );

  if (mine.length > 0) {
    await sb
      .from("lesson_rsvp")
      .delete()
      .in("id", mine.map((row) => row.id as number));
  }

  return NextResponse.json({ ok: true });
}