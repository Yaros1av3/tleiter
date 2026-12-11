import { NextResponse } from "next/server";

import { getParticipant } from "@/lib/bcAuth";
import { getStaff } from "@/lib/bcStaff";
import { canvasRead, gameEnabled, getSettings, loadPlayers, loadRoom } from "@/lib/gamesServer";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/* Рисунок: новые штрихи с позиции since. Если rev поменялся, клиент стирает холст и читает с нуля. */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const room = await loadRoom(url.searchParams.get("code") ?? "");
  if (!room || room.type !== "draw") return NextResponse.json({ closed: true });

  if (req.headers.get("authorization")) {
    if (!(await getStaff(req))) return NextResponse.json({ error: "auth" }, { status: 401 });
  } else {
    const p = await getParticipant();
    if (!p) return NextResponse.json({ error: "auth" }, { status: 401 });
    if (!gameEnabled(await getSettings(), room.type)) return NextResponse.json({ disabled: true });
    const players = await loadPlayers(room.id);
    if (!players.some((x) => x.participant_id === p.id)) return NextResponse.json({ error: "notjoined" }, { status: 403 });
  }

  const since = Math.max(0, Number(url.searchParams.get("since")) || 0);
  const knownRev = Number(url.searchParams.get("rev"));
  const first = await canvasRead(room.id, since);
  // если рисунок стёрли или он поменялся, отдаём с начала
  if (since > 0 && knownRev !== first.rev) return NextResponse.json({ ...(await canvasRead(room.id, 0)), reset: true });
  return NextResponse.json({ ...first, reset: false });
}