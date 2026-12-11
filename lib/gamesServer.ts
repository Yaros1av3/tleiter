import "server-only";
import { randomInt } from "crypto";

import { getSupabaseAdmin } from "@/lib/supabaseAdmin";
import { WORDS_DE, WORDS_RU } from "@/lib/drawWords";

/* ============================================================
   Игры: серверная логика. Сервер хранит всё состояние игры,
   телефоны только показывают его и отправляют действия.
   Секреты (правильные ответы, роли) клиентам не отдаются.
   ============================================================ */

export type GameType = "quiz" | "mafia" | "draw";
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
export type GameSettings = { all: boolean; quiz: boolean; mafia: boolean; draw: boolean };

export async function getSettings(): Promise<GameSettings> {
  const s: GameSettings = { all: true, quiz: true, mafia: true, draw: true };
  const { data } = await sb().from("game_settings").select("key, enabled");
  for (const r of data ?? []) {
    if (r.key === "all" || r.key === "quiz" || r.key === "mafia" || r.key === "draw") s[r.key as keyof GameSettings] = !!r.enabled;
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
/* manual (по умолчанию): ведущий сам двигает игру, таймеров нет */
const isManual = (r: Room) => r.config.manual !== false;
const dl = (r: Room, ms: number): number | null => (isManual(r) ? null : Date.now() + ms);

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
    state: { phase: "roles", round: 0, deadlineAt: dl(room, ROLES_MS), announce: null, winner: null },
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
    state: { ...st, phase: "night", round: (st.round ?? 0) + 1, deadlineAt: dl(room, NIGHT_MS), announce: null },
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

  if (healer && saveId === healer.id) {
    await sb().from("game_players").update({ data: { ...healer.data, selfHealed: true } }).eq("id", healer.id);
  }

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
    state: { ...st, phase: "day", announce, deadlineAt: dl(room, (Number(room.config.dayTime) || 120) * 1000) },
  });
}

function toVote(room: Room): Promise<Room | null> {
  return saveRoom(room, {
    secret: { ...room.secret, votes: {} },
    state: { ...room.state, phase: "vote", deadlineAt: dl(room, VOTE_MS) },
  });
}

async function resolveVote(room: Room, players: Player[], skip = false): Promise<Room | null> {
  const st = room.state;
  const votes: Record<string, number> = skip ? {} : room.secret.votes ?? {};
  const alive = players.filter((p) => p.alive);
  const aliveIds = new Set(alive.map((p) => p.id));

  const tally = new Map<number, number>();
  let skips = 0;
  for (const voter of alive) {
    if (votes[voter.id] === undefined) continue;
    const t = Number(votes[voter.id]);
    if (t === 0) skips++;
    else if (t > 0 && aliveIds.has(t)) tally.set(t, (tally.get(t) ?? 0) + 1);
  }
  const max = tally.size ? Math.max(...tally.values()) : 0;
  const top = [...tally.entries()].filter(([, n]) => n === max).map(([id]) => id);
  // «никого» набрал не меньше всех — никого не изгоняем
  const executedId = max > 0 && top.length === 1 && skips < max ? top[0] : null;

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
    state: { ...st, phase: "night", round: (st.round ?? 0) + 1, deadlineAt: dl(room, NIGHT_MS), announce },
  });
}

/* force=true: ведущий нажал «дальше» */
async function mafiaTick(room: Room, players: Player[], force = false): Promise<Room> {
  const st = room.state;
  const now = Date.now();
  const alive = players.filter((p) => p.alive);
  let next: Room | null = null;

  const auto = !isManual(room) && !!st.deadlineAt;
  const late = auto && now >= st.deadlineAt;
  if (st.phase === "roles" && (force || late)) next = await toNight(room);
  else if (st.phase === "night") {
    const done = alive.filter((p) => room.secret.night?.[p.id] !== undefined).length;
    if (force || (auto && (done >= alive.length || late))) next = await resolveNight(room, players);
  } else if (st.phase === "day" && (force || late)) next = await toVote(room);
  else if (st.phase === "vote") {
    const done = alive.filter((p) => room.secret.votes?.[p.id] !== undefined).length;
    if (force || (auto && (done >= alive.length || late))) next = await resolveVote(room, players);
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
  const skipVote = kind === "vote" && target === 0;
  const t = players.find((p) => p.id === target && p.alive);
  if (!t && !skipVote) return "bad";
  if (t && kind === "vote" && t.id === player.id) return "bad";
  if (t && kind === "night" && t.id === player.id) {
    if (player.role !== "healer" || player.data?.selfHealed) return "bad";
  }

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
  } else if (room.type === "draw") {
    if (action === "start" && room.status === "lobby") r = await drawStart(room, players);
    else if (action === "reveal" && room.state.phase === "draw") r = await drawReveal(room, players);
    else if (action === "next") r = await drawNext(room, players);
    else if (action === "finish") r = await drawFinish(room, players);
  } else {
    if (action === "start" && room.status === "lobby") r = await mafiaStart(room, players);
    else if (action === "next" && room.status === "playing") r = await mafiaTick(room, players, true);
    else if (action === "skipvote" && (room.state.phase === "day" || room.state.phase === "vote")) r = await resolveVote(room, players, true);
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
    room = room.type === "quiz" ? await quizTick(room, players) : room.type === "draw" ? await drawTick(room, players) : await mafiaTick(room, players);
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

  if (room.type === "quiz") return quizView(room, players, viewer, common);
  if (room.type === "draw") return drawView(room, players, viewer, common);
  return mafiaView(room, players, viewer, common);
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
    out.nightPicks = room.secret.night ?? {};
    out.votePicks = room.secret.votes ?? {};
    out.manual = isManual(room);
  } else {
    const me = players.find((p) => p.id === viewer.player.id) ?? viewer.player;
    out.mine = {
      role: me.role,
      alive: me.alive,
      check: me.data?.check ?? null,
      mates: me.role === "traitor" ? players.filter((p) => p.role === "traitor" && p.id !== me.id).map((p) => p.nickname) : [],
      canSelfHeal: me.role === "healer" && !me.data?.selfHealed,
      nightDone: room.secret.night?.[me.id] !== undefined,
      voted: room.secret.votes?.[me.id] !== undefined,
    };
  }
  return out;
}


/* ============================================================
   РИСУЙ И УГАДЫВАЙ
   Рисует по очереди каждый игрок, остальные угадывают слово.
   ============================================================ */
const DRAW_PREP_MS = 3500;

const normGuess = (v: string) =>
  v
    .toLowerCase()
    .replace(/ß/g, "ss")
    .replace(/ё/g, "е")
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/[^\p{L}\p{N}]/gu, "");

const wordMain = (w: string) => w.split("|")[0].trim();
const wordHint = (w: string) => wordMain(w).replace(/[^\s\-]/gu, "_");

function setCanvas(roomId: number, chunks: unknown[], rev?: number) {
  return sb()
    .from("game_canvas")
    .upsert({ room_id: roomId, rev: rev ?? Math.floor(Math.random() * 1e9), chunks });
}

export async function drawStart(room: Room, players: Player[]): Promise<Room | null> {
  if (players.length < 2) return null;
  const cycles = Math.min(3, Math.max(1, Number(room.config.cycles) || 1));
  let order: number[] = [];
  for (let i = 0; i < cycles; i++) order = order.concat(shuffle(players.map((p) => p.id)));
  const base = room.config.lang === "de" ? WORDS_DE : WORDS_RU;
  const custom = Array.isArray(room.config.words) ? (room.config.words as string[]) : [];
  const pool = shuffle([...base, ...custom]);
  const secret = { order, pool, word: "" };
  const started = await saveRoom(room, {
    status: "playing",
    secret,
    state: { phase: "lobby", round: -1, rounds: order.length },
  });
  if (!started) return null;
  return drawRound(started, 0);
}

async function drawRound(room: Room, round: number): Promise<Room | null> {
  const order: number[] = room.secret.order ?? [];
  const pool: string[] = room.secret.pool ?? [];
  const word = pool[round % Math.max(1, pool.length)] ?? "";
  const time = [60, 90, 120].includes(Number(room.config.time)) ? Number(room.config.time) : 90;
  const startAt = Date.now() + DRAW_PREP_MS;
  await setCanvas(room.id, []);
  return saveRoom(room, {
    secret: { ...room.secret, word },
    state: { phase: "draw", round, rounds: order.length, drawerId: order[round], time, startAt, endAt: startAt + time * 1000 },
  });
}

export async function drawReveal(room: Room, players: Player[]): Promise<Room | null> {
  const st = room.state;
  const { data: ans } = await sb().from("game_answers").select("player_id, q, choice, points").eq("room_id", room.id);
  const solved = (ans ?? []).filter((a) => a.q === st.round && a.choice === 1);
  const drawerPoints = Math.min(1000, solved.length * 150);
  if (st.drawerId && drawerPoints > 0) {
    await sb().from("game_answers").insert({ room_id: room.id, player_id: st.drawerId, q: st.round, choice: 2, ms: 0, points: drawerPoints });
  }
  const { data: all } = await sb().from("game_answers").select("player_id, points").eq("room_id", room.id);
  const scores = new Map<number, number>();
  for (const a of all ?? []) scores.set(a.player_id, (scores.get(a.player_id) ?? 0) + a.points);
  await Promise.all(players.map((p) => sb().from("game_players").update({ score: scores.get(p.id) ?? 0 }).eq("id", p.id)));
  return saveRoom(room, { state: { ...st, phase: "reveal", word: wordMain(room.secret.word ?? "") } });
}

export async function drawNext(room: Room, players: Player[]): Promise<Room | null> {
  const st = room.state;
  if (st.phase === "draw") return null;
  if (st.phase !== "reveal") return null;
  if (st.round + 1 < st.rounds) return drawRound(room, st.round + 1);
  return saveRoom(room, { status: "finished", state: { phase: "podium", round: st.round, rounds: st.rounds } });
}

export async function drawFinish(room: Room, players: Player[]): Promise<Room | null> {
  let r: Room | null = room;
  if (r.state.phase === "draw") r = await drawReveal(r, players);
  if (!r) return null;
  return saveRoom(r, { status: "finished", state: { phase: "podium", round: r.state.round, rounds: r.state.rounds } });
}

async function drawTick(room: Room, players: Player[]): Promise<Room> {
  const st = room.state;
  if (st.phase !== "draw") return room;
  const now = Date.now();
  let all = false;
  if (now > st.startAt && players.length > 1) {
    const { count } = await sb().from("game_answers").select("id", { count: "exact", head: true }).eq("room_id", room.id).eq("q", st.round).eq("choice", 1);
    all = (count ?? 0) >= players.length - 1;
  }
  if (now > st.endAt + 800 || all) return (await drawReveal(room, players)) ?? room;
  return room;
}

export async function drawGuess(room: Room, player: Player, text: string): Promise<"ok" | "wrong" | "late" | "drawer" | "already"> {
  const st = room.state;
  if (st.phase !== "draw") return "late";
  if (st.drawerId === player.id) return "drawer";
  const now = Date.now();
  if (now < st.startAt - 300 || now > st.endAt + 800) return "late";
  const g = normGuess(text.slice(0, 60));
  if (!g) return "wrong";
  const variants = String(room.secret.word ?? "").split("|").map(normGuess).filter(Boolean);
  if (!variants.includes(g)) return "wrong";
  const total = st.time * 1000;
  const left = Math.max(0, Math.min(total, st.endAt - now));
  const points = 300 + Math.round(700 * (left / total));
  const { error } = await sb().from("game_answers").insert({ room_id: room.id, player_id: player.id, q: st.round, choice: 1, ms: Math.max(0, now - st.startAt), points });
  if (error) return error.code === "23505" ? "already" : "wrong";
  return "ok";
}

/* ---------- холст ---------- */
export type Chunk = { id: string; c: number; w: number; p: number[] };

function cleanChunks(raw: unknown): Chunk[] {
  if (!Array.isArray(raw)) return [];
  const out: Chunk[] = [];
  for (const r of raw.slice(0, 40)) {
    const id = typeof r?.id === "string" ? r.id.slice(0, 24) : "";
    const c = Number(r?.c);
    const w = Number(r?.w);
    const p = Array.isArray(r?.p) ? (r.p as unknown[]).slice(0, 120).map((n) => Math.round(Number(n))) : [];
    if (!id || !Number.isInteger(c) || c < 0 || c > 6 || !Number.isInteger(w) || w < 0 || w > 2 || p.length < 2) continue;
    const pts: number[] = [];
    for (let i = 0; i + 1 < p.length; i += 2) {
      pts.push(Math.max(0, Math.min(1000, p[i] || 0)), Math.max(0, Math.min(750, p[i + 1] || 0)));
    }
    out.push({ id, c, w, p: pts });
  }
  return out;
}

export async function canvasRead(roomId: number, since: number) {
  const { data } = await sb().from("game_canvas").select("rev, chunks").eq("room_id", roomId).maybeSingle();
  const chunks = ((data?.chunks ?? []) as Chunk[]);
  return { rev: (data?.rev as number | undefined) ?? 0, total: chunks.length, chunks: chunks.slice(Math.max(0, since)) };
}

export async function canvasAct(room: Room, player: Player, action: "draw" | "undo" | "clear", raw: unknown): Promise<boolean> {
  const st = room.state;
  if (st.phase !== "draw" || st.drawerId !== player.id) return false;
  const { data } = await sb().from("game_canvas").select("rev, chunks").eq("room_id", room.id).maybeSingle();
  let chunks = ((data?.chunks ?? []) as Chunk[]);
  const rev = (data?.rev as number | undefined) ?? 0;
  if (action === "draw") {
    const add = cleanChunks(raw);
    if (add.length === 0 || chunks.length + add.length > 4000) return add.length === 0;
    chunks = chunks.concat(add);
    await setCanvas(room.id, chunks, rev);
    return true;
  }
  if (action === "clear") {
    await setCanvas(room.id, []);
    return true;
  }
  const lastId = chunks.length ? chunks[chunks.length - 1].id : null;
  if (lastId) await setCanvas(room.id, chunks.filter((c) => c.id !== lastId));
  return true;
}

async function drawView(room: Room, players: Player[], viewer: Viewer, common: Record<string, any>) {
  const st = room.state;
  const list = players.map((p) => ({ id: p.id, nickname: p.nickname, avatar: p.avatar, team: null, score: p.score }));
  const out: Record<string, any> = { ...common, round: st.round ?? 0, rounds: st.rounds ?? 0, players: list };

  if (st.phase === "draw" || st.phase === "reveal") {
    const drawer = players.find((p) => p.id === st.drawerId);
    out.drawer = drawer ? { id: drawer.id, nickname: drawer.nickname, avatar: drawer.avatar } : null;
    out.time = { startAt: st.startAt, endAt: st.endAt, total: st.time };
    const { data: ans } = await sb().from("game_answers").select("player_id, choice, points").eq("room_id", room.id).eq("q", st.round);
    const solved = (ans ?? []).filter((a) => a.choice === 1);
    out.solved = solved.map((a) => ({ id: a.player_id, points: a.points }));
    out.hint = wordHint(String(room.secret.word ?? ""));
    if (st.phase === "reveal") {
      out.word = st.word;
      out.drawerPoints = (ans ?? []).find((a) => a.choice === 2)?.points ?? 0;
    }
    if (!viewer.host) {
      const isDrawer = viewer.player.id === st.drawerId;
      out.isDrawer = isDrawer;
      if (isDrawer) out.word = wordMain(String(room.secret.word ?? ""));
      out.iSolved = solved.some((a) => a.player_id === viewer.player.id);
    }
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