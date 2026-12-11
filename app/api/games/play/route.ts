import { NextResponse } from "next/server";

import { getParticipant } from "@/lib/bcAuth";
import { getSupabaseAdmin } from "@/lib/supabaseAdmin";
import {
  ROOM_TTL_MS,
  canvasAct,
  cleanNick,
  drawGuess,
  gameEnabled,
  getSettings,
  loadPlayers,
  loadRoom,
  mafiaAct,
  quizAnswer,
  type GameType,
} from "@/lib/gamesServer";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/* Для подростка: какие игры открыты сейчас */
export async function GET() {
  const p = await getParticipant();
  if (!p) return NextResponse.json({ error: "auth" }, { status: 401 });

  const settings = await getSettings();
  if (!settings.all) return NextResponse.json({ enabled: false, rooms: [] });

  const sb = getSupabaseAdmin();
  const since = new Date(Date.now() - ROOM_TTL_MS).toISOString();
  const { data: rooms } = await sb
    .from("game_rooms")
    .select("id, code, type, status, mode, host_name")
    .in("status", ["lobby", "playing"])
    .gte("created_at", since)
    .order("id", { ascending: false });

  const ids = (rooms ?? []).map((r) => r.id as number);
  const { data: mine } = ids.length
    ? await sb.from("game_players").select("room_id").eq("participant_id", p.id).in("room_id", ids)
    : { data: [] as { room_id: number }[] };
  const joined = new Set((mine ?? []).map((m) => m.room_id));

  const open = (rooms ?? [])
    .filter((r) => gameEnabled(settings, r.type as GameType))
    .filter((r) => r.status === "lobby" || joined.has(r.id as number))
    .map((r) => ({ code: r.code, type: r.type, status: r.status, mode: r.mode, host: r.host_name, joined: joined.has(r.id as number) }));

  return NextResponse.json({ enabled: true, rooms: open, nickname: p.nickname });
}

export async function POST(req: Request) {
  const p = await getParticipant();
  if (!p) return NextResponse.json({ error: "auth" }, { status: 401 });

  const body = await req.json().catch(() => null);
  if (!body?.action) return NextResponse.json({ error: "bad" }, { status: 400 });

  const room = await loadRoom(String(body.code ?? ""));
  if (!room) return NextResponse.json({ error: "closed" }, { status: 404 });
  const settings = await getSettings();
  if (!gameEnabled(settings, room.type)) return NextResponse.json({ error: "disabled" }, { status: 403 });

  const sb = getSupabaseAdmin();
  const players = await loadPlayers(room.id);
  const me = players.find((x) => x.participant_id === p.id);

  if (body.action === "join") {
    if (me) return NextResponse.json({ ok: true });
    if (room.status !== "lobby") return NextResponse.json({ error: "started" }, { status: 409 });
    if (players.length >= 60) return NextResponse.json({ error: "full" }, { status: 409 });

    const nickname = cleanNick(body.nickname);
    if (nickname.length < 2) return NextResponse.json({ error: "nick" }, { status: 400 });
    if (players.some((x) => x.nickname.toLowerCase() === nickname.toLowerCase())) {
      return NextResponse.json({ error: "nick_taken" }, { status: 409 });
    }
    const avatar = typeof body.avatar === "string" && /^[a-z]{2,12}:\d$/.test(body.avatar) ? body.avatar : "angel:0";

    const { error } = await sb.from("game_players").insert({ room_id: room.id, participant_id: p.id, nickname, avatar });
    if (error) return NextResponse.json({ error: error.code === "23505" ? "nick_taken" : "db" }, { status: 409 });
    return NextResponse.json({ ok: true });
  }

  if (!me) return NextResponse.json({ error: "notjoined" }, { status: 403 });

  if (body.action === "leave") {
    if (room.status === "lobby") await sb.from("game_players").delete().eq("id", me.id);
    return NextResponse.json({ ok: true });
  }

  if (body.action === "answer" && room.type === "quiz") {
    const r = await quizAnswer(room, me, Number(body.choice));
    return NextResponse.json(r === "ok" ? { ok: true } : { error: r }, { status: r === "ok" ? 200 : 409 });
  }

  if ((body.action === "night" || body.action === "vote") && room.type === "mafia") {
    const r = await mafiaAct(room, me, body.action, Number(body.target), players);
    return NextResponse.json(r === "ok" ? { ok: true } : { error: r }, { status: r === "ok" ? 200 : 409 });
  }

  if (room.type === "draw") {
    if (body.action === "guess") {
      const r = await drawGuess(room, me, String(body.text ?? ""));
      return NextResponse.json({ result: r });
    }
    if (body.action === "draw" || body.action === "undo" || body.action === "clear") {
      const ok = await canvasAct(room, me, body.action, body.chunks);
      return NextResponse.json(ok ? { ok: true } : { error: "notdrawer" }, { status: ok ? 200 : 409 });
    }
  }

  return NextResponse.json({ error: "bad" }, { status: 400 });
}