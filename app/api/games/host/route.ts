import { NextResponse } from "next/server";

import { getStaff } from "@/lib/bcStaff";
import { getSupabaseAdmin } from "@/lib/supabaseAdmin";
import { hostAction, loadPlayers, loadRoom, newCode, type Question } from "@/lib/gamesServer";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/* Ведущий (служитель): создать комнату и управлять игрой */
export async function POST(req: Request) {
  const staff = await getStaff(req);
  if (!staff) return NextResponse.json({ error: "auth" }, { status: 401 });

  const body = await req.json().catch(() => null);
  if (!body?.action) return NextResponse.json({ error: "bad" }, { status: 400 });
  const sb = getSupabaseAdmin();

  if (body.action === "create") {
    const type = body.type === "mafia" ? "mafia" : body.type === "quiz" ? "quiz" : body.type === "draw" ? "draw" : null;
    if (!type) return NextResponse.json({ error: "bad" }, { status: 400 });

    let hostName: string | null = null;
    if (staff.memberId) {
      const { data: m } = await sb.from("team_members").select("first_name, last_name").eq("id", staff.memberId).maybeSingle();
      if (m) hostName = `${m.first_name} ${m.last_name}`.trim();
    }

    let secret: Record<string, unknown> = {};
    let quizSetId: number | null = null;
    let mode = "solo";
    const config: Record<string, unknown> = {};

    if (type === "quiz") {
      const { data: set } = await sb.from("quiz_sets").select("id, questions").eq("id", Number(body.quiz_set_id)).maybeSingle();
      const qs = (set?.questions ?? []) as Question[];
      if (!set || qs.length === 0) return NextResponse.json({ error: "noquiz" }, { status: 400 });
      secret = { questions: qs };
      quizSetId = set.id as number;
      mode = body.mode === "team" ? "team" : "solo";
      config.teams = Math.min(4, Math.max(2, Number(body.teams) || 2));
    } else if (type === "draw") {
      config.lang = body.lang === "de" ? "de" : "ru";
      config.time = [60, 90, 120].includes(Number(body.time)) ? Number(body.time) : 90;
      config.cycles = Math.min(3, Math.max(1, Number(body.cycles) || 1));
      config.words = typeof body.words === "string"
        ? body.words.split("\n").map((w: string) => w.trim().slice(0, 40)).filter(Boolean).slice(0, 200)
        : [];
    } else {
      config.prophet = body.prophet !== false;
      config.healer = body.healer !== false;
      config.manual = body.manual !== false;
      config.dayTime = [60, 120, 180, 300].includes(Number(body.dayTime)) ? Number(body.dayTime) : 120;
    }

    // прежние незакрытые комнаты этого ведущего закрываем, чтобы не копились
    await sb.from("game_rooms").update({ status: "closed" }).eq("host_user", staff.userId).in("status", ["lobby", "playing"]);

    const code = await newCode();
    const { error } = await sb.from("game_rooms").insert({
      code,
      type,
      host_user: staff.userId,
      host_name: hostName,
      quiz_set_id: quizSetId,
      mode,
      config,
      secret,
      state: { phase: "lobby" },
    });
    if (error) return NextResponse.json({ error: "db" }, { status: 500 });
    return NextResponse.json({ ok: true, code });
  }

  const room = await loadRoom(String(body.code ?? ""));
  if (!room) return NextResponse.json({ error: "closed" }, { status: 404 });
  const players = await loadPlayers(room.id);
  const res = await hostAction(room, players, String(body.action), body);
  if (res.error) return NextResponse.json({ error: res.error }, { status: 409 });
  return NextResponse.json({ ok: true });
}