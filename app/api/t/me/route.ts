import { NextRequest, NextResponse } from "next/server";

import { getSupabaseAdmin } from "@/lib/supabaseAdmin";
import { getParticipant } from "@/lib/bcAuth";
import { berlinToday } from "@/lib/pushServer";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const escapeLike = (value: string) => value.replace(/[\\%_]/g, "\\$&");

/*
 * Данные подростка для приложения /t: кто он, на какие уроки отмечен,
 * какие уроки его служения уже проходили (для серии подряд).
 */
export async function GET(request: NextRequest) {
  try {
    const p = await getParticipant();
    if (!p) return NextResponse.json({ participant: null }, { headers: { "Cache-Control": "no-store" } });

    const service = request.nextUrl.searchParams.get("service") === "12:30" ? "12:30" : "10:00";
    const sb = getSupabaseAdmin();
    const today = berlinToday();

    /* запоминаем выбранное служение, чтобы служитель видел подростка в нужном списке */
    if (request.nextUrl.searchParams.get("service") && (p as { service?: string | null }).service !== service) {
      await sb.from("bc_participants").update({ service }).eq("id", p.id);
    }

    /* своя дата рождения: нужна только для поздравления в личном кабинете */
    let birthDate: string | null = null;
    if (p.teen_id) {
      const { data: teen } = await sb.from("teens").select("birth_date").eq("id", p.teen_id).maybeSingle();
      birthDate = (teen?.birth_date as string | null) ?? null;
    }

    const from = new Date(Date.now() - 400 * 86400000).toISOString().slice(0, 10);

    // все уроки этого служения за последний год
    const { data: lessons } = await sb
      .from("schedule_entries")
      .select("id, schedule_date")
      .eq("entry_type", "lesson")
      .eq("service_time", service)
      .gte("schedule_date", from)
      .order("schedule_date", { ascending: true })
      .limit(500);

    /*
     * Серия и уровни считаются только по отметкам служителей «действительно был»
     * (lesson_attendance). Записи «я буду» (lesson_rsvp) нужны только для будущих уроков.
     */
    let attended: string[] = [];
    const { data: marks } = await sb.from("lesson_attendance").select("schedule_entry_id, marked_by").eq("participant_id", p.id);
    const markIds = (marks ?? []).map((row) => row.schedule_entry_id as number);
    const selfIds = new Set((marks ?? []).filter((row) => row.marked_by == null).map((row) => row.schedule_entry_id as number));

    if (markIds.length > 0) {
      const { data: entries } = await sb
        .from("schedule_entries")
        .select("id, schedule_date, entry_type")
        .in("id", markIds);

      attended = Array.from(
        new Set(
          (entries ?? [])
            .filter((entry) => entry.entry_type === "lesson")
            .map((entry) => entry.schedule_date as string),
        ),
      ).sort();
    }

    // будущие уроки, на которые подросток записался
    const rsvpIds = new Set<number>();

    if (p.teen_id) {
      const { data } = await sb.from("lesson_rsvp").select("schedule_entry_id").eq("teen_id", p.teen_id);
      for (const row of data ?? []) rsvpIds.add(row.schedule_entry_id as number);
    }

    const { data: byName } = await sb
      .from("lesson_rsvp")
      .select("schedule_entry_id")
      .is("teen_id", null)
      .ilike("first_name", escapeLike(p.first_name))
      .ilike("last_name", escapeLike(p.last_name));
    for (const row of byName ?? []) rsvpIds.add(row.schedule_entry_id as number);

    const going: number[] = [];

    if (rsvpIds.size > 0) {
      const { data: entries } = await sb
        .from("schedule_entries")
        .select("id, schedule_date, entry_type")
        .in("id", Array.from(rsvpIds));

      for (const entry of entries ?? []) {
        if (entry.entry_type === "lesson" && (entry.schedule_date as string) >= today) going.push(entry.id as number);
      }
    }

    /* причины отсутствия: уважительные уроки серию не рвут */
    const { data: absenceRows } = await sb
      .from("lesson_absence")
      .select("schedule_entry_id, status, reason")
      .eq("participant_id", p.id);

    const absences = (absenceRows ?? []).map((row) => ({
      entry_id: Number(row.schedule_entry_id),
      status: String(row.status),
      reason: (row.reason as string | null) ?? null,
    }));

    const excusedIds = new Set(absences.filter((a) => a.status === "excused").map((a) => a.entry_id));
    const attendedSet = new Set(attended);

    const lessonDates = (lessons ?? [])
      .filter((l) => !(excusedIds.has(Number(l.id)) && !attendedSet.has(l.schedule_date as string)))
      .map((l) => l.schedule_date as string)
      .filter((d) => d <= today);

    /* последние 8 недель: для «исправить серию» */
    const since = new Date(Date.now() - 56 * 86400000).toISOString().slice(0, 10);
    const markSet = new Set(markIds);
    const past = (lessons ?? [])
      .filter((l) => (l.schedule_date as string) <= today && (l.schedule_date as string) >= since)
      .map((l) => ({
        id: Number(l.id),
        date: l.schedule_date as string,
        attended: markSet.has(Number(l.id)),
        self: selfIds.has(Number(l.id)),
        absence: absences.find((a) => a.entry_id === Number(l.id))?.status ?? null,
      }))
      .sort((a, b) => b.date.localeCompare(a.date));

    const { data: awardRows } = await sb
      .from("teen_awards")
      .select("id, title_de, title_ru, note, icon, created_at")
      .eq("participant_id", p.id)
      .order("created_at", { ascending: false })
      .limit(50);

    return NextResponse.json(
      {
        participant: {
          id: p.id,
          first_name: p.first_name,
          last_name: p.last_name,
          nickname: p.nickname,
          lang: p.lang,
          avatar_url: p.avatar_url,
        },
        birthDate,
        lessonDates,
        attended,
        going,
        absences,
        past,
        awards: awardRows ?? [],
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    console.error("teens me error:", error);
    return NextResponse.json({ error: "server" }, { status: 500 });
  }
}