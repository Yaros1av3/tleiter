import { NextRequest, NextResponse } from "next/server";

import { getSupabaseAdmin } from "@/lib/supabaseAdmin";
import { berlinToday, configurePush, sendToUsers } from "@/lib/pushServer";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

/*
 * Напоминания о сроках задач проектов.
 * Раз в день (pg_cron, только с секретом NOTIFY_SECRET): всем, кто назначен ответственным
 * или исполнителем, приходит push за день до срока и в день срока.
 * Отправляем только в 08:00 по Берлину. Для проверки: ?force=1 (тоже только с секретом).
 */

function addDays(date: string, days: number) {
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

function berlinHour() {
  return Number(
    new Intl.DateTimeFormat("en-GB", {
      timeZone: "Europe/Berlin",
      hour: "2-digit",
      hour12: false,
    }).format(new Date()),
  );
}

function cut(text: string, max = 60) {
  const t = text.replace(/\s+/g, " ").trim();
  return t.length > max ? t.slice(0, max - 1) + "…" : t;
}

type Item = {
  id: number;
  title: string;
  deadline: string;
  assigned_to: number | null;
  project_id: number | null;
};

export async function POST(request: NextRequest) {
  const secret = process.env.NOTIFY_SECRET;
  const given = request.headers.get("x-notify-secret");

  if (!secret || !given || given !== secret) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const force = request.nextUrl.searchParams.get("force") === "1";

  if (!force && berlinHour() !== 8) {
    return NextResponse.json({ sent: 0, skipped: "not 08:00 Berlin" });
  }

  if (!configurePush()) {
    return NextResponse.json({ error: "VAPID not configured" }, { status: 500 });
  }

  const supabase = getSupabaseAdmin();
  const today = berlinToday();
  const tomorrow = addDays(today, 1);

  const { data: itemRows, error } = await supabase
    .from("work_items")
    .select("id, title, deadline, assigned_to, project_id")
    .in("deadline", [today, tomorrow])
    .neq("status", "completed");

  if (error) {
    console.error("deadline query error:", error);
    return NextResponse.json({ error: "query" }, { status: 500 });
  }

  const items = (itemRows ?? []) as Item[];
  if (items.length === 0) return NextResponse.json({ sent: 0 });

  const itemIds = items.map((i) => i.id);

  const [{ data: takerRows }, { data: doneRows }, { data: muteRows }] = await Promise.all([
    supabase.from("work_item_members").select("item_id, member_id").in("item_id", itemIds),
    supabase.from("notify_task_deadline").select("item_id, deadline, kind").in("item_id", itemIds),
    supabase.from("notify_mutes").select("user_id").eq("category", "task"),
  ]);

  const muted = new Set((muteRows ?? []).map((r) => r.user_id as string));
  const alreadySent = new Set((doneRows ?? []).map((r) => `${r.item_id}|${r.deadline}|${r.kind}`));

  /* люди по каждой задаче: ответственный + исполнители */
  const memberIdsOf = new Map<number, Set<number>>();
  for (const item of items) {
    const set = new Set<number>();
    if (item.assigned_to) set.add(Number(item.assigned_to));
    memberIdsOf.set(item.id, set);
  }
  for (const row of takerRows ?? []) {
    memberIdsOf.get(row.item_id as number)?.add(Number(row.member_id));
  }

  const allMemberIds = Array.from(new Set(Array.from(memberIdsOf.values()).flatMap((s) => Array.from(s))));
  if (allMemberIds.length === 0) return NextResponse.json({ sent: 0 });

  const { data: members } = await supabase
    .from("team_members")
    .select("id, user_id, first_name")
    .in("id", allMemberIds);

  const userOf = new Map<number, { userId: string; first: string }>();
  for (const m of members ?? []) {
    if (m.user_id) userOf.set(Number(m.id), { userId: m.user_id as string, first: String(m.first_name ?? "") });
  }

  const projectIds = Array.from(new Set(items.map((i) => i.project_id).filter(Boolean))) as number[];
  const { data: projects } = projectIds.length
    ? await supabase.from("work_projects").select("id, title").in("id", projectIds)
    : { data: [] as { id: number; title: string }[] };
  const projectTitle = new Map((projects ?? []).map((p) => [Number(p.id), String(p.title)]));

  /* что отправляем каждому человеку: отдельно «сегодня» и «завтра» */
  type Bucket = { first: string; today: Item[]; tomorrow: Item[] };
  const perUser = new Map<string, Bucket>();
  const logRows: { item_id: number; deadline: string; kind: string }[] = [];

  for (const item of items) {
    const kind = item.deadline === today ? "today" : "tomorrow";
    if (alreadySent.has(`${item.id}|${item.deadline}|${kind}`)) continue;

    for (const memberId of memberIdsOf.get(item.id) ?? []) {
      const u = userOf.get(memberId);
      if (!u || muted.has(u.userId)) continue;

      const bucket = perUser.get(u.userId) ?? { first: u.first, today: [], tomorrow: [] };
      bucket[kind].push(item);
      perUser.set(u.userId, bucket);
    }

    logRows.push({ item_id: item.id, deadline: item.deadline, kind });
  }

  /* сначала записываем в журнал, чтобы повторный запуск не продублировал push */
  if (logRows.length > 0) {
    await supabase.from("notify_task_deadline").upsert(logRows, { onConflict: "item_id,deadline,kind", ignoreDuplicates: true });
  }

  let sent = 0;

  for (const [userId, bucket] of perUser) {
    const list = [...bucket.today, ...bucket.tomorrow];
    const only = list.length === 1 ? list[0] : null;

    let title: string;
    let body: string;

    if (only) {
      const isToday = bucket.today.length === 1;
      title = isToday ? "TLight — срок задачи сегодня" : "TLight — срок задачи завтра";
      body = `${bucket.first ? bucket.first + ", " : ""}«${cut(only.title)}»${
        only.project_id && projectTitle.get(only.project_id) ? ` (${projectTitle.get(only.project_id)})` : ""
      }: срок ${isToday ? "сегодня" : "завтра"}.`;
    } else {
      title = "TLight — сроки задач";
      const parts: string[] = [];
      if (bucket.today.length) parts.push(`сегодня: ${bucket.today.length}`);
      if (bucket.tomorrow.length) parts.push(`завтра: ${bucket.tomorrow.length}`);
      body = `${bucket.first ? bucket.first + ", у" : "У"} тебя задачи со сроком (${parts.join(", ")}): ${list
        .slice(0, 3)
        .map((i) => `«${cut(i.title, 30)}»`)
        .join(", ")}${list.length > 3 ? " и др." : ""}.`;
    }

    try {
      sent += await sendToUsers(supabase, [userId], {
        title,
        body,
        url: only?.project_id ? `/work/${only.project_id}` : "/work",
        tag: `task-deadline-${today}-${userId.slice(0, 8)}`,
      });
    } catch (err) {
      console.error("deadline push error:", err);
    }
  }

  return NextResponse.json({ sent, people: perUser.size, tasks: logRows.length });
}