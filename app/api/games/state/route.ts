import { NextResponse } from "next/server";

import { getParticipant } from "@/lib/bcAuth";
import { getStaff } from "@/lib/bcStaff";
import { buildView, gameEnabled, getSettings, loadPlayers, loadRoom } from "@/lib/gamesServer";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/* Текущее состояние игры: для ведущего (по токену служителя) или для игрока (по cookie подростка) */
export async function GET(req: Request) {
  const code = new URL(req.url).searchParams.get("code") ?? "";
  const room = await loadRoom(code);
  if (!room) return NextResponse.json({ closed: true });

  if (req.headers.get("authorization")) {
    const staff = await getStaff(req);
    if (!staff) return NextResponse.json({ error: "auth" }, { status: 401 });
    return NextResponse.json({ view: await buildView(room, { host: true }) });
  }

  const p = await getParticipant();
  if (!p) return NextResponse.json({ error: "auth" }, { status: 401 });

  const settings = await getSettings();
  if (!gameEnabled(settings, room.type)) return NextResponse.json({ disabled: true });

  const players = await loadPlayers(room.id);
  const player = players.find((x) => x.participant_id === p.id);
  if (!player) {
    return NextResponse.json({
      needJoin: true,
      room: { code: room.code, type: room.type, status: room.status, mode: room.mode },
      nickname: p.nickname,
    });
  }
  return NextResponse.json({ view: await buildView(room, { host: false, player }) });
}