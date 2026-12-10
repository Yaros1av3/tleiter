import { NextResponse } from "next/server";

import { getStaff } from "@/lib/bcStaff";
import { cleanQuestions } from "@/lib/gamesServer";
import { getSupabaseAdmin } from "@/lib/supabaseAdmin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/* Квизы, которые служители готовят сами */
export async function GET(req: Request) {
  const staff = await getStaff(req);
  if (!staff) return NextResponse.json({ error: "auth" }, { status: 401 });
  const sb = getSupabaseAdmin();
  const id = Number(new URL(req.url).searchParams.get("id"));

  if (id) {
    const { data } = await sb.from("quiz_sets").select("id, title, topic, questions, created_by, created_by_name").eq("id", id).maybeSingle();
    if (!data) return NextResponse.json({ error: "notfound" }, { status: 404 });
    return NextResponse.json({ quiz: { ...data, mine: data.created_by === staff.userId || staff.isAdmin } });
  }

  const { data } = await sb
    .from("quiz_sets")
    .select("id, title, topic, questions, created_by, created_by_name, updated_at")
    .order("updated_at", { ascending: false });
  const quizzes = (data ?? []).map((q) => ({
    id: q.id,
    title: q.title,
    topic: q.topic,
    count: Array.isArray(q.questions) ? q.questions.length : 0,
    by: q.created_by_name,
    mine: q.created_by === staff.userId || staff.isAdmin,
  }));
  return NextResponse.json({ quizzes });
}

export async function POST(req: Request) {
  const staff = await getStaff(req);
  if (!staff) return NextResponse.json({ error: "auth" }, { status: 401 });
  const body = await req.json().catch(() => null);
  if (!body?.action) return NextResponse.json({ error: "bad" }, { status: 400 });
  const sb = getSupabaseAdmin();

  if (body.action === "delete") {
    const { data: q } = await sb.from("quiz_sets").select("created_by").eq("id", Number(body.id)).maybeSingle();
    if (!q) return NextResponse.json({ error: "notfound" }, { status: 404 });
    if (q.created_by !== staff.userId && !staff.isAdmin) return NextResponse.json({ error: "forbidden" }, { status: 403 });
    await sb.from("quiz_sets").delete().eq("id", Number(body.id));
    return NextResponse.json({ ok: true });
  }

  if (body.action === "save") {
    const title = typeof body.title === "string" ? body.title.trim().slice(0, 80) : "";
    const topic = typeof body.topic === "string" ? body.topic.trim().slice(0, 80) : "";
    const questions = cleanQuestions(body.questions);
    if (!title) return NextResponse.json({ error: "title" }, { status: 400 });
    if (!questions) return NextResponse.json({ error: "questions" }, { status: 400 });

    if (body.id) {
      const { data: q } = await sb.from("quiz_sets").select("created_by").eq("id", Number(body.id)).maybeSingle();
      if (!q) return NextResponse.json({ error: "notfound" }, { status: 404 });
      if (q.created_by !== staff.userId && !staff.isAdmin) return NextResponse.json({ error: "forbidden" }, { status: 403 });
      await sb.from("quiz_sets").update({ title, topic: topic || null, questions, updated_at: new Date().toISOString() }).eq("id", Number(body.id));
      return NextResponse.json({ ok: true, id: Number(body.id) });
    }

    let name: string | null = null;
    if (staff.memberId) {
      const { data: m } = await sb.from("team_members").select("first_name, last_name").eq("id", staff.memberId).maybeSingle();
      if (m) name = `${m.first_name} ${m.last_name}`.trim();
    }
    const { data, error } = await sb
      .from("quiz_sets")
      .insert({ title, topic: topic || null, questions, created_by: staff.userId, created_by_name: name })
      .select("id")
      .single();
    if (error) return NextResponse.json({ error: "db" }, { status: 500 });
    return NextResponse.json({ ok: true, id: data.id });
  }

  return NextResponse.json({ error: "bad" }, { status: 400 });
}