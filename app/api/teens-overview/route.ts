import { NextResponse } from "next/server";

import { getSupabaseAdmin } from "@/lib/supabaseAdmin";
import { getStaff } from "@/lib/bcStaff";
import { computeStats, berlinToday } from "@/lib/teensProgress";
import { maskEmail } from "@/lib/teensAuth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Sb = ReturnType<typeof getSupabaseAdmin>;

type Row = Record<string, unknown>;

/* читаем таблицу страницами, чтобы не упереться в лимит 1000 строк */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function fetchAll(sb: Sb, table: string, columns: string, filter?: (q: any) => any): Promise<Row[]> {
  const out: Row[] = [];
  for (let from = 0; from < 20000; from += 1000) {
    let q = sb.from(table).select(columns).range(from, from + 999);
    if (filter) q = filter(q);
    const { data, error } = await q;
    if (error) {
      console.error("teens-overview fetch", table, error.message);
      break;
    }
    out.push(...((data ?? []) as unknown as Row[]));
    if (!data || data.length < 1000) break;
  }
  return out;
}

const norm = (v: unknown) => String(v ?? "").trim().toLowerCase();

/*
 * Сводка по кабинету подростков для всей команды:
 * кто зарегистрирован, кто заходил, посещаемость, серии, уровни и баллы Bibel-Challenge.
 * Видят все служители (вошедшие в приложение), менять аккаунты могут только админы
 * и ответственные служители — это проверяет /api/bc-admin.
 */
export async function GET(req: Request) {
  const staff = await getStaff(req);
  if (!staff) return NextResponse.json({ error: "auth" }, { status: 401 });

  const sb = getSupabaseAdmin();
  const today = berlinToday();
  const from = new Date(Date.now() - 400 * 86400000).toISOString().slice(0, 10);

  /* участники: если поля email ещё нет в базе, читаем без него */
  const baseCols =
    "id, teen_id, first_name, last_name, nickname, avatar_url, mentor_id, status, is_guest, lang, created_at, last_login_at";
  let participants = await fetchAll(sb, "bc_participants", `${baseCols}, email`);
  if (participants.length === 0) {
    participants = await fetchAll(sb, "bc_participants", baseCols);
  }

  const [entries, rsvps, team, seasonRes, teensCount, attendRows, absenceRows, awardRows] = await Promise.all([
    fetchAll(sb, "schedule_entries", "id, schedule_date, service_time", (q) =>
      q.eq("entry_type", "lesson").gte("schedule_date", from),
    ),
    fetchAll(sb, "lesson_rsvp", "schedule_entry_id, teen_id, first_name, last_name"),
    fetchAll(sb, "team_members", "id, first_name, last_name"),
    sb.from("bc_seasons").select("id, title_de, title_ru").eq("status", "active").maybeSingle(),
    sb.from("teens").select("id", { count: "exact", head: true }),
    fetchAll(sb, "lesson_attendance", "schedule_entry_id, participant_id"),
    fetchAll(sb, "lesson_absence", "schedule_entry_id, participant_id, status").catch(() => [] as Row[]),
    fetchAll(sb, "teen_awards", "id, participant_id, title_de, title_ru, note, icon, given_by_name, created_at"),
  ]);

  /* подтверждённые служителями отметки и награды */
  const attendByPid = new Map<number, number[]>();
  for (const r of attendRows) {
    const k = Number(r.participant_id);
    attendByPid.set(k, [...(attendByPid.get(k) ?? []), Number(r.schedule_entry_id)]);
  }

  /* уважительные причины: такие уроки серию не рвут */
  const excusedByPid = new Map<number, Set<number>>();
  for (const r of absenceRows) {
    if (r.status !== "excused") continue;
    const k = Number(r.participant_id);
    const set = excusedByPid.get(k) ?? new Set<number>();
    set.add(Number(r.schedule_entry_id));
    excusedByPid.set(k, set);
  }

  const awardsByPid = new Map<number, Row[]>();
  for (const r of awardRows) {
    const k = Number(r.participant_id);
    awardsByPid.set(k, [...(awardsByPid.get(k) ?? []), r]);
  }

  /* уроки */
  const entryInfo = new Map<number, { date: string; service: string }>();
  const lessonDatesByService: Record<string, Set<string>> = { "10:00": new Set(), "12:30": new Set() };

  for (const e of entries) {
    const service = String(e.service_time ?? "").slice(0, 5);
    const date = String(e.schedule_date);
    entryInfo.set(Number(e.id), { date, service });
    if (lessonDatesByService[service] && date <= today) lessonDatesByService[service].add(date);
  }

  /* отметки по подросткам */
  const byTeen = new Map<number, Row[]>();
  const byName = new Map<string, Row[]>();
  for (const r of rsvps) {
    if (r.teen_id != null) {
      const k = Number(r.teen_id);
      byTeen.set(k, [...(byTeen.get(k) ?? []), r]);
    } else {
      const k = `${norm(r.first_name)}|${norm(r.last_name)}`;
      byName.set(k, [...(byName.get(k) ?? []), r]);
    }
  }

  /* баллы Bibel-Challenge активного сезона */
  const pointsByPid = new Map<number, { points: number; days_done: number }>();
  let ranks: { min_points: number; name_de: string; name_ru: string }[] = [];
  const season = seasonRes.data as { id: number; title_de: string; title_ru: string } | null;

  if (season) {
    const [pts, rk] = await Promise.all([
      fetchAll(sb, "bc_season_points", "participant_id, points, days_done", (q) => q.eq("season_id", season.id)),
      sb.from("bc_ranks").select("min_points, name_de, name_ru").order("min_points"),
    ]);
    for (const r of pts) {
      pointsByPid.set(Number(r.participant_id), {
        points: Number(r.points) || 0,
        days_done: Number(r.days_done) || 0,
      });
    }
    ranks = (rk.data ?? []) as typeof ranks;
  }

  const rankOf = (points: number) => {
    let found = ranks[0] ?? null;
    for (const r of ranks) if (points >= r.min_points) found = r;
    return found ? { ru: found.name_ru, de: found.name_de } : null;
  };

  const teamName = new Map<number, string>(
    team.map((m) => [Number(m.id), `${m.first_name} ${m.last_name}`.trim()]),
  );

  const perLesson = new Map<string, number>(); // подтверждено
  const rsvpPerLesson = new Map<string, number>(); // записались

  const list = participants.map((p) => {
    const rows = [
      ...(p.teen_id != null ? (byTeen.get(Number(p.teen_id)) ?? []) : []),
      ...(byName.get(`${norm(p.first_name)}|${norm(p.last_name)}`) ?? []),
    ];

    const attendedSet = new Set<string>(); // подтверждено служителем
    const rsvpPast = new Set<string>(); // записывался на прошедшие уроки
    const going: string[] = [];
    const serviceCount: Record<string, number> = { "10:00": 0, "12:30": 0 };

    for (const r of rows) {
      const info = entryInfo.get(Number(r.schedule_entry_id));
      if (!info) continue;
      if (info.date > today) {
        going.push(info.date);
        continue;
      }
      rsvpPast.add(info.date);
      const key = `${info.date}|${info.service}`;
      rsvpPerLesson.set(key, (rsvpPerLesson.get(key) ?? 0) + 1);
    }

    for (const entryId of attendByPid.get(Number(p.id)) ?? []) {
      const info = entryInfo.get(entryId);
      if (!info || info.date > today) continue;
      attendedSet.add(info.date);
      if (serviceCount[info.service] != null) serviceCount[info.service] += 1;
      const key = `${info.date}|${info.service}`;
      perLesson.set(key, (perLesson.get(key) ?? 0) + 1);
    }

    const service = serviceCount["12:30"] > serviceCount["10:00"] ? "12:30" : "10:00";
    const attended = Array.from(attendedSet).sort();
    const excusedDates = new Set<string>();
    for (const entryId of excusedByPid.get(Number(p.id)) ?? []) {
      const info = entryInfo.get(entryId);
      if (info && !attendedSet.has(info.date)) excusedDates.add(info.date);
    }
    const lessonDates = Array.from(lessonDatesByService[service]).filter((d) => !excusedDates.has(d)).sort();
    const stats = computeStats(attended, lessonDates, today);
    const pts = pointsByPid.get(Number(p.id)) ?? null;
    const noShows = Array.from(rsvpPast).filter((d) => !attendedSet.has(d)).length;

    return {
      id: Number(p.id),
      teen_id: p.teen_id == null ? null : Number(p.teen_id),
      first_name: String(p.first_name ?? ""),
      last_name: String(p.last_name ?? ""),
      nickname: String(p.nickname ?? ""),
      avatar_url: (p.avatar_url as string | null) ?? null,
      status: p.status === "blocked" ? "blocked" : "active",
      is_guest: Boolean(p.is_guest),
      lang: p.lang === "ru" ? "ru" : "de",
      created_at: String(p.created_at),
      last_login_at: (p.last_login_at as string | null) ?? null,
      email: p.email ? maskEmail(String(p.email)) : "",
      can_reset: staff.isAdmin || (p.mentor_id != null && Number(p.mentor_id) === staff.memberId),
      mentor: p.mentor_id != null ? (teamName.get(Number(p.mentor_id)) ?? null) : null,
      service,
      attended,
      lessonDates,
      going: going.sort(),
      rsvp_past: rsvpPast.size,
      no_shows: noShows,
      awards: (awardsByPid.get(Number(p.id)) ?? [])
        .map((a) => ({
          id: Number(a.id),
          title_de: (a.title_de as string | null) ?? null,
          title_ru: (a.title_ru as string | null) ?? null,
          note: (a.note as string | null) ?? null,
          icon: String(a.icon ?? "star"),
          given_by_name: (a.given_by_name as string | null) ?? null,
          created_at: String(a.created_at),
        }))
        .sort((x, y) => y.created_at.localeCompare(x.created_at)),
      stats,
      bc: pts ? { ...pts, rank: rankOf(pts.points) } : null,
    };
  });

  /* посещаемость по последним урокам (оба служения вместе): был / записался */
  const sumBy = (m: Map<string, number>) => {
    const out = new Map<string, number>();
    for (const [key, count] of m) {
      const [date] = key.split("|");
      out.set(date, (out.get(date) ?? 0) + count);
    }
    return out;
  };
  const confirmedMap = sumBy(perLesson);
  const rsvpMap = sumBy(rsvpPerLesson);
  const allPastDates = new Set<string>();
  for (const s of Object.values(lessonDatesByService)) for (const d of s) allPastDates.add(d);
  const lessonsChart = Array.from(allPastDates)
    .sort()
    .slice(-12)
    .map((date) => ({ date, count: confirmedMap.get(date) ?? 0, rsvp: rsvpMap.get(date) ?? 0 }));

  return NextResponse.json(
    {
      me: { isAdmin: staff.isAdmin, memberId: staff.memberId },
      today,
      season: season ? { id: season.id, title_ru: season.title_ru, title_de: season.title_de } : null,
      teensInBase: teensCount.count ?? 0,
      participants: list,
      lessonsChart,
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}