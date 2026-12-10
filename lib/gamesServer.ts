import "server-only";
import { randomInt } from "crypto";

import { getSupabaseAdmin } from "@/lib/supabaseAdmin";

/* ============================================================
   Игры: серверная логика. Сервер хранит всё состояние игры,
   телефоны только показывают его и отправляют действия.
   Секреты (правильные ответы, роли) клиентам не отдаются.
   ============================================================ */

export type GameType = "quiz" | "mafia";
export type Question = { q: string; options: string[]; correct: number; time: number };

export type Room = {
  id: number;
  code: string;
  type: GameType;
  status: "lobby" | "playing" | "finished" | "closed";
  host_user: string | null;
  host_name: string | null;
  quiz_set_id: number | null;
  mode: "solo" | "team";
  config: Record<string, any>;
  state: Record<string, any>;
  secret: Record<string, any>;
  version: number;
  created_at: string;
  updated_at: string;
};

export type Player = {
  id: number;
  room_id: number;
  participant_id: number;
  nickname: string;
  avatar: string | null;
  team: number | null;
  score: number;
  alive: boolean;
  role: string | null;
  data: Record<string, any>;
  joined_at: string;
};

export const ROOM_TTL_MS = 6 * 3600 * 1000;
export const MAFIA_MIN_PLAYERS = 5;
const sb = () => getSupabaseAdmin();

/* ---------- настройки (включить / скрыть игры) ---------- */
export type GameSettings = { all: boolean; quiz: boolean; mafia: boolean };

export async function getSettings(): Promise<GameSettings> {
  const s: GameSettings = { all: true, quiz: true, mafia: true };
  const { data } = await sb().from("game_settings").select("key, enabled");
  for (const r of data ?? []) {
    if (r.key === "all" || r.key === "quiz" || r.key === "mafia") s[r.key as keyof GameSettings] = !!r.enabled;
  }
  return s;
}

export const gameEnabled = (s: GameSettings, type: GameType) => s.all && s[type];

/* ---------- комнаты ---------- */
export async function loadRoom(code: string): Promise<Room | null> {
  const { data } = await sb()
    .from("game_rooms")
    .select("*")
    .eq("code", code)
    .neq("status", "closed")
    .order("id", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (!data) return null;
  const room = data as Room;
  if (Date.now() - new Date(room.created_at).getTime() > ROOM_TTL_MS) return null;
  return room;
}

export async function loadPlayers(roomId: number): Promise<Player[]> {
  const { data } = await sb().from("game_players").select("*").eq("room_id", roomId).order("id");
  return (data ?? []) as Player[];
}

/* Сохранить с проверкой версии: если кто-то успел раньше, вернёт null */
export async function saveRoom(
  room: Room,
  patch: Partial<Pick<Room, "state" | "secret" | "status" | "config">>,
): Promise<Room | null> {
  const { data } = await sb()
    .from("game_rooms")
    .update({ ...patch, version: room.version + 1, updated_at: new Date().toISOString() })
    .eq("id", room.id)
    .eq("version", room.version)
    .select("*");
  return data && data.length > 0 ? (data[0] as Room) : null;
}

export async function newCode(): Promise<string> {
  for (let i = 0; i < 20; i++) {
    const code = String(randomInt(10000, 100000));
    const { data } = await sb().from("game_rooms").select("id").eq("code", code).in("status", ["lobby", "playing"]).maybeSingle();
    if (!data) return code;
  }
  return String(randomInt(100000, 1000000));
}

function shuffle<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = randomInt(0, i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/* ============================================================
   КВИЗ
   ============================================================ */
const questionsOf = (room: Room): Question[] => (room.secret?.questions ?? []) as Question[];

export async function quizStart(room: Room, players: Player[]): Promise<Room | null> {
  if (players.length < 1 || questionsOf(room).length < 1) return null;
  if (room.mode === "team") {
    const n = Math.min(4, Math.max(2, Number(room.config.teams) || 2));
    const order = shuffle(players);
    await Promise.all(order.map((p, i) => sb().from("game_players").update({ team: i % n }).eq("id", p.id)));
  }
  return startQuestion(room, 0);
}

function startQuestion(room: Room, q: number): Promise<Room | null> {
  const qs = questionsOf(room);
  const now = Date.now();
  const startAt = now + 3500; // 3, 2, 1 на экране
  const endAt = startAt + qs[q].time * 1000;
  return saveRoom(room, { status: "playing", state: { phase: "question", q, startAt, endAt } });
}

export async function quizReveal(room: Room, players: Player[]): Promise<Room | null> {
  const st = room.state;
  const q = questionsOf(room)[st.q];
  if (!q) return null;
  const { data: ans } = await sb().from("game_answers").select("player_id, q, choice, points").eq("room_id", room.id);
  const dist = q.options.map(() => 0);
  const scores = new Map<number, number>();
  for (const a of ans ?? []) {
    scores.set(a.player_id, (scores.get(a.player_id) ?? 0) + a.points);
    if (a.q === st.q && a.choice >= 0 && a.choice < dist.length) dist[a.choice]++;
  }
  await Promise.all(players.map((p) => sb().from("game_players").update({ score: scores.get(p.id) ?? 0 }).eq("id", p.id)));
  return saveRoom(room, { state: { ...st, phase: "reveal", dist } });
}

export async function quizNext(room: Room): Promise<Room | null> {
  const st = room.state;
  if (st.phase !== "reveal") return null;
  if (st.q + 1 < questionsOf(room).length) return startQuestion(room, st.q + 1);
  return saveRoom(room, { status: "finished", state: { phase: "podium", q: st.q } });
}

export async function quizFinish(room: Room, players: Player[]): Promise<Room | null> {
  let r: Room | null = room;
  if (r.state.phase === "question") r = await quizReveal(r, players);
  if (!r) return null;
  return saveRoom(r, { status: "finished", state: { phase: "podium", q: r.state.q } });
}

async function quizTick(room: Room, players: Player[]): Promise<Room> {
  const st = room.state;
  if (st.phase !== "question") return room;
  const now = Date.now();
  let allAnswered = false;
  if (players.length > 0 && now > st.startAt) {
    const { count } = await sb().from("game_answers").select("id", { count: "exact", head: true }).eq("room_id", room.id).eq("q", st.q);
    allAnswered = (count ?? 0) >= players.length;
  }
  if (now > st.endAt + 800 || allAnswered) return (await quizReveal(room, players)) ?? room;
  return room;
}

export async function quizAnswer(room: Room, player: Player, choice: number): Promise<"ok" | "late" | "already" | "bad"> {
  const st = room.state;
  const q = questionsOf(room)[st.q];
  if (st.phase !== "question" || !q) return "late";
  if (!Number.isInteger(choice) || choice < 0 || choice >= q.options.length) return "bad";
  const now = Date.now();
  if (now < st.startAt - 300 || now > st.endAt + 800) return "late";
  const ms = Math.max(0, now - st.startAt);
  const limit = q.time * 1000;
  const points = choice === q.correct ? Math.round(1000 * (1 - Math.min(1, ms / limit) / 2)) : 0;
  const { error } = await sb().from("game_answers").insert({ room_id: room.id, player_id: player.id, q: st.q, choice, ms, points });
  if (error) return error.code === "23505" ? "already" : "bad";
  return "ok";
}

/* ============================================================
   МАФИЯ (христианская тема)
   traitor  - Предатель (Иуда)
   disciple - Ученик
   prophet  - Пророк (ночью узнаёт, предатель ли игрок)
   healer   - Целитель (ночью спасает одного)
   ============================================================ */
const NIGHT_MS = 60_000;
const VOTE_MS = 60_000;
const ROLES_MS = 25_000;

function plurality(ids: number[]): number | null {
  if (ids.length === 0) return null;
  const c = new Map<number, number>();
  for (const id of ids) c.set(id, (c.get(id) ?? 0) + 1);
  const max = Math.max(...c.values());
  const top = [...c.entries()].filter(([, n]) => n === max).map(([id]) => id);
  return top[randomInt(0, top.length)];
}

export async function mafiaStart(room: Room, players: Player[]): Promise<Room | null> {
  const n = players.length;
  if (n < MAFIA_MIN_PLAYERS) return null;
  const traitors = Math.max(1, Math.floor(n / 4));
  const roles: string[] = Array(traitors).fill("traitor");
  if (room.config.prophet !== false) roles.push("prophet");
  if (room.config.healer !== false) roles.push("healer");
  while (roles.length < n) roles.push("disciple");
  const order = shuffle(players);
  await Promise.all(
    order.map((p, i) => sb().from("game_players").update({ role: roles[i], alive: true, data: {} }).eq("id", p.id)),
  );
  return saveRoom(room, {
    status: "playing",
    secret: { night: {}, votes: {} },
    state: { phase: "roles", round: 0, deadlineAt: Date.now() + ROLES_MS, announce: null, winner: null },
  });
}

function winnerOf(players: Player[]): "traitors" | "disciples" | null {
  const alive = players.filter((p) => p.alive);
  const t = alive.filter((p) => p.role === "traitor").length;
  const o = alive.length - t;
  if (t === 0) return "disciples";
  if (t >= o) return "traitors";
  return null;
}

function toNight(room: Room): Promise<Room | null> {
  const st = room.state;
  return saveRoom(room, {
    secret: { ...room.secret, night: {}, votes: {} },
    state: { ...st, phase: "night", round: (st.round ?? 0) + 1, deadlineAt: Date.now() + NIGHT_MS, announce: null },
  });
}

async function resolveNight(room: Room, players: Player[]): Promise<Room | null> {
  const st = room.state;
  const night: Record<string, number> = room.secret.night ?? {};
  const alive = players.filter((p) => p.alive);
  const aliveIds = new Set(alive.map((p) => p.id));

  const picks = alive
    .filter((p) => p.role === "traitor")
    .map((p) => Number(night[p.id]))
    .filter((id) => id > 0 && aliveIds.has(id));
  const victimId = plurality(picks);
  const healer = alive.find((p) => p.role === "healer");
  const saveId = healer ? Number(night[healer.id]) : 0;
  const saved = victimId !== null && saveId === victimId;
  const deadId = victimId !== null && !saved ? victimId : null;

  const prophet = alive.find((p) => p.role === "prophet");
  if (prophet) {
    const tid = Number(night[prophet.id]);
    const target = players.find((p) => p.id === tid && p.alive);
    if (target) {
      await sb()
        .from("game_players")
        .update({ data: { ...prophet.data, check: { round: st.round, nickname: target.nickname, traitor: target.role === "traitor" } } })
        .eq("id", prophet.id);
    }
  }

  let announce: Record<string, any> = saved ? { kind: "saved" } : { kind: "quiet" };
  const after = players.map((p) => ({ ...p }));
  if (deadId !== null) {
    await sb().from("game_players").update({ alive: false }).eq("id", deadId);
    const d = after.find((p) => p.id === deadId)!;
    d.alive = false;
    announce = { kind: "killed", id: d.id, nickname: d.nickname, role: d.role };
  }

  const winner = winnerOf(after);
  if (winner) {
    return saveRoom(room, { status: "finished", state: { ...st, phase: "over", announce, winner } });
  }
  return saveRoom(room, {
    secret: { ...room.secret, votes: {} },
    state: { ...st, phase: "day", announce, deadlineAt: Date.now() + (Number(room.config.dayTime) || 120) * 1000 },
  });
}

function toVote(room: Room): Promise<Room | null> {
  return saveRoom(room, {
    secret: { ...room.secret, votes: {} },
    state: { ...room.state, phase: "vote", deadlineAt: Date.now() + VOTE_MS },
  });
}

async function resolveVote(room: Room, players: Player[]): Promise<Room | null> {
  const st = room.state;
  const votes: Record<string, number> = room.secret.votes ?? {};
  const alive = players.filter((p) => p.alive);
  const aliveIds = new Set(alive.map((p) => p.id));

  const tally = new Map<number, number>();
  for (const voter of alive) {
    const t = Number(votes[voter.id]);
    if (t > 0 && aliveIds.has(t)) tally.set(t, (tally.get(t) ?? 0) + 1);
  }
  const max = tally.size ? Math.max(...tally.values()) : 0;
  const top = [...tally.entries()].filter(([, n]) => n === max).map(([id]) => id);
  const executedId = max > 0 && top.length === 1 ? top[0] : null;

  const after = players.map((p) => ({ ...p }));
  let announce: Record<string, any> = { kind: "noexec" };
  if (executedId !== null) {
    await sb().from("game_players").update({ alive: false }).eq("id", executedId);
    const d = after.find((p) => p.id === executedId)!;
    d.alive = false;
    announce = { kind: "executed", id: d.id, nickname: d.nickname, role: d.role };
  }

  const winner = winnerOf(after);
  if (winner) return saveRoom(room, { status: "finished", state: { ...st, phase: "over", announce, winner } });
  return saveRoom(room, {
    secret: { ...room.secret, night: {}, votes: {} },
    state: { ...st, phase: "night", round: (st.round ?? 0) + 1, deadlineAt: Date.now() + NIGHT_MS, announce },
  });
}

/* force=true: ведущий нажал «дальше» */
async function mafiaTick(room: Room, players: Player[], force = false): Promise<Room> {
  const st = room.state;
  const now = Date.now();
  const alive = players.filter((p) => p.alive);
  let next: Room | null = null;

  if (st.phase === "roles" && (force || now >= st.deadlineAt)) next = await toNight(room);
  else if (st.phase === "night") {
    const done = alive.filter((p) => room.secret.night?.[p.id] !== undefined).length;
    if (force || done >= alive.length || now >= st.deadlineAt) next = await resolveNight(room, players);
  } else if (st.phase === "day" && (force || now >= st.deadlineAt)) next = await toVote(room);
  else if (st.phase === "vote") {
    const done = alive.filter((p) => room.secret.votes?.[p.id] !== undefined).length;
    if (force || done >= alive.length || now >= st.deadlineAt) next = await resolveVote(room, players);
  }
  return next ?? room;
}

export async function mafiaAct(
  room: Room,
  player: Player,
  kind: "night" | "vote",
  target: number,
  players: Player[],
): Promise<"ok" | "bad" | "late"> {
  const st = room.state;
  if (!player.alive) return "bad";
  if (kind === "night" && st.phase !== "night") return "late";
  if (kind === "vote" && st.phase !== "vote") return "late";
  const t = players.find((p) => p.id === target && p.alive);
  if (!t) return "bad";
  if (kind === "vote" && t.id === player.id) return "bad";
  if (kind === "night" && player.role !== "healer" && t.id === player.id) return "bad";

  const key = kind === "night" ? "night" : "votes";
  const cur = { ...(room.secret[key] ?? {}) };
  if (cur[player.id] !== undefined && kind === "night") return "ok"; // ночью выбор окончательный
  cur[player.id] = target;
  const saved = await saveRoom(room, { secret: { ...room.secret, [key]: cur } });
  if (!saved) {
    // кто-то записал одновременно, повторяем один раз
    const fresh = await loadRoomById(room.id);
    if (!fresh) return "bad";
    const again = { ...(fresh.secret[key] ?? {}) };
    again[player.id] = target;
    await saveRoom(fresh, { secret: { ...fresh.secret, [key]: again } });
  }
  return "ok";
}

async function loadRoomById(id: number): Promise<Room | null> {
  const { data } = await sb().from("game_rooms").select("*").eq("id", id).maybeSingle();
  return (data as Room) ?? null;
}

/* ============================================================
   Действия ведущего
   ============================================================ */
export async function hostAction(
  room: Room,
  players: Player[],
  action: string,
  body: Record<string, any>,
): Promise<{ room?: Room; error?: string }> {
  if (action === "close") {
    const r = await saveRoom(room, { status: "closed" });
    return r ? { room: r } : { error: "conflict" };
  }
  if (action === "kick") {
    const id = Number(body.player_id);
    if (room.status !== "lobby") return { error: "started" };
    await sb().from("game_players").delete().eq("id", id).eq("room_id", room.id);
    return { room };
  }

  let r: Room | null = null;
  if (room.type === "quiz") {
    if (action === "start" && room.status === "lobby") r = await quizStart(room, players);
    else if (action === "reveal" && room.state.phase === "question") r = await quizReveal(room, players);
    else if (action === "next") r = await quizNext(room);
    else if (action === "finish") r = await quizFinish(room, players);
  } else {
    if (action === "start" && room.status === "lobby") r = await mafiaStart(room, players);
    else if (action === "next" && room.status === "playing") r = await mafiaTick(room, players, true);
  }
  if (!r) return { error: "cannot" };
  return { room: r };
}

/* ============================================================
   Состояние для экрана (для ведущего или для игрока)
   ============================================================ */
export type Viewer = { host: true } | { host: false; player: Player };

/* Сначала продвигаем игру по времени, затем собираем вид */
export async function buildView(roomIn: Room, viewer: Viewer) {
  let room = roomIn;
  let players = await loadPlayers(room.id);

  if (room.status === "playing") {
    const before = room.version;
    room = room.type === "quiz" ? await quizTick(room, players) : await mafiaTick(room, players);
    if (room.version !== before) {
      const fresh = await loadRoomById(room.id);
      if (fresh) room = fresh;
      players = await loadPlayers(room.id);
    }
  }

  const me = viewer.host ? null : players.find((p) => p.id === viewer.player.id) ?? viewer.player;
  const common = {
    serverNow: Date.now(),
    room: { code: room.code, type: room.type, status: room.status, mode: room.mode, host: room.host_name, teams: Number(room.config.teams) || 0 },
    phase: room.state.phase ?? "lobby",
    me: me ? { id: me.id, nickname: me.nickname, avatar: me.avatar, team: me.team } : null,
  };

  return room.type === "quiz" ? quizView(room, players, viewer, common) : mafiaView(room, players, viewer, common);
}

async function quizView(room: Room, players: Player[], viewer: Viewer, common: Record<string, any>) {
  const st = room.state;
  const qs = questionsOf(room);
  const list = players.map((p) => ({ id: p.id, nickname: p.nickname, avatar: p.avatar, team: p.team, score: p.score }));
  const out: Record<string, any> = { ...common, total: qs.length, q: st.q ?? -1, players: list };

  if (st.phase === "question" || st.phase === "reveal") {
    const q = qs[st.q];
    out.question = { text: q.q, options: q.options, time: q.time, startAt: st.startAt, endAt: st.endAt };
    const { data: ans } = await sb().from("game_answers").select("player_id, choice, points").eq("room_id", room.id).eq("q", st.q);
    const mine = viewer.host ? null : (ans ?? []).find((a) => a.player_id === viewer.player.id);
    if (viewer.host) out.answeredCount = (ans ?? []).length;
    else out.answered = !!mine;
    if (st.phase === "reveal") {
      out.correct = q.correct;
      out.dist = st.dist;
      if (mine) {
        out.myChoice = mine.choice;
        out.myPoints = mine.points;
      }
      out.answeredIds = (ans ?? []).filter((a) => a.choice === q.correct).map((a) => a.player_id);
    }
  }
  return out;
}

async function mafiaView(room: Room, players: Player[], viewer: Viewer, common: Record<string, any>) {
  const st = room.state;
  const over = st.phase === "over";
  const list = players.map((p) => ({
    id: p.id,
    nickname: p.nickname,
    avatar: p.avatar,
    alive: p.alive,
    role: !p.alive || over ? p.role : null,
  }));
  const alive = players.filter((p) => p.alive);
  const out: Record<string, any> = {
    ...common,
    round: st.round ?? 0,
    deadlineAt: st.deadlineAt ?? null,
    announce: st.announce ?? null,
    winner: st.winner ?? null,
    players: list,
    config: { prophet: room.config.prophet !== false, healer: room.config.healer !== false },
  };

  if (viewer.host) {
    out.nightDone = alive.filter((p) => room.secret.night?.[p.id] !== undefined).length;
    out.voteDone = alive.filter((p) => room.secret.votes?.[p.id] !== undefined).length;
    out.aliveCount = alive.length;
    out.roles = Object.fromEntries(players.map((p) => [p.id, p.role]));
  } else {
    const me = players.find((p) => p.id === viewer.player.id) ?? viewer.player;
    out.mine = {
      role: me.role,
      alive: me.alive,
      check: me.data?.check ?? null,
      mates: me.role === "traitor" ? players.filter((p) => p.role === "traitor" && p.id !== me.id).map((p) => p.nickname) : [],
      nightDone: room.secret.night?.[me.id] !== undefined,
      voted: room.secret.votes?.[me.id] !== undefined,
    };
  }
  return out;
}

/* ---------- проверка и чистка ---------- */
export function cleanNick(v: unknown): string {
  return typeof v === "string" ? v.trim().replace(/\s+/g, " ").slice(0, 16) : "";
}

export function cleanQuestions(raw: unknown): Question[] | null {
  if (!Array.isArray(raw) || raw.length < 1 || raw.length > 40) return null;
  const out: Question[] = [];
  for (const r of raw) {
    const q = typeof r?.q === "string" ? r.q.trim().slice(0, 240) : "";
    const rawOpts: unknown[] = Array.isArray(r?.options) ? r.options.slice(0, 4) : [];
    const kept = rawOpts
      .map((o, i) => ({ text: typeof o === "string" ? o.trim().slice(0, 120) : "", i }))
      .filter((o) => o.text);
    const options = kept.map((o) => o.text);
    const correct = kept.findIndex((o) => o.i === Number(r?.correct));
    const time = [10, 15, 20, 30, 45, 60, 90, 120].includes(Number(r?.time)) ? Number(r.time) : 20;
    if (!q || options.length < 2 || correct < 0) return null;
    out.push({ q, options, correct, time });
  }
  return out;
}