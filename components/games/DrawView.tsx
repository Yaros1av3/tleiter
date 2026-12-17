"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Check, Clock, Eraser, Send, Trash2, Undo2 } from "lucide-react";

import { music, sfxs, useSoundVersion } from "@/lib/gameSound";

import { COLORS_DRAW, WIDTHS_DRAW, useTick, type Lang } from "@/lib/gamesClient";
import { GameAvatar, PlayerChip, Podium } from "@/components/games/GameParts";
import { rank, type QuizPlayer } from "@/components/games/QuizView";

export type DrawViewData = {
  serverNow: number;
  room: { code: string; type: "draw"; status: string; host: string | null };
  phase: "lobby" | "draw" | "reveal" | "podium";
  me: { id: number; nickname: string; avatar: string | null } | null;
  round: number;
  rounds: number;
  players: QuizPlayer[];
  drawer?: { id: number; nickname: string; avatar: string | null } | null;
  time?: { startAt: number; endAt: number; total: number };
  solved?: { id: number; points: number }[];
  hint?: string;
  word?: string;
  drawerPoints?: number;
  isDrawer?: boolean;
  iSolved?: boolean;
};

export type Chunk = { id: string; c: number; w: number; p: number[] };
export type CanvasData = { rev?: number; total?: number; chunks?: Chunk[]; closed?: boolean; error?: string };

const TX = {
  ru: {
    round: "Раунд",
    draws: "Рисует",
    youDraw: "Ты рисуешь",
    draw: "Нарисуй слово",
    guess: "Угадай, что нарисовано",
    placeholder: "Твой ответ",
    send: "Отправить",
    wrong: "Не то, пробуй ещё",
    right: "Верно!",
    solved: "Угадали",
    ready: "Приготовьтесь",
    word: "Слово",
    full: "Очки",
    final: "Итоги игры",
    lobby: "Ты в игре. Ждём, пока ведущий начнёт.",
    undo: "Отменить",
    clear: "Стереть всё",
    eraser: "Ластик",
    wait: "Ждём ведущего",
    you: "Ты",
    pts: "очк.",
    drawerPts: "Художник",
  },
  de: {
    round: "Runde",
    draws: "Malt",
    youDraw: "Du malst",
    draw: "Male das Wort",
    guess: "Rate, was gemalt wird",
    placeholder: "Deine Antwort",
    send: "Senden",
    wrong: "Leider nein, versuch es nochmal",
    right: "Richtig!",
    solved: "Erraten",
    ready: "Macht euch bereit",
    word: "Wort",
    full: "Punkte",
    final: "Ergebnis",
    lobby: "Du bist dabei. Wir warten auf den Start.",
    undo: "Zurück",
    clear: "Alles löschen",
    eraser: "Radierer",
    wait: "Warten auf die Leitung",
    you: "Du",
    pts: "Pkt.",
    drawerPts: "Maler",
  },
};

/* ---------- рисование штриха на холсте (координаты 0..1000 x 0..750) ---------- */
function paintChunk(ctx: CanvasRenderingContext2D, ch: Chunk, last: Map<string, [number, number]>) {
  const pts = ch.p;
  if (pts.length < 2) return;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.strokeStyle = COLORS_DRAW[ch.c] ?? "#000";
  ctx.lineWidth = WIDTHS_DRAW[ch.w] ?? 8;
  const prev = last.get(ch.id);
  ctx.beginPath();
  let i = 0;
  if (prev) {
    ctx.moveTo(prev[0], prev[1]);
  } else {
    ctx.moveTo(pts[0], pts[1]);
    ctx.lineTo(pts[0] + 0.01, pts[1]);
    i = 2;
  }
  for (; i < pts.length; i += 2) ctx.lineTo(pts[i], pts[i + 1]);
  ctx.stroke();
  last.set(ch.id, [pts[pts.length - 2], pts[pts.length - 1]]);
}

function whiten(c: HTMLCanvasElement | null) {
  const ctx = c?.getContext("2d");
  if (!c || !ctx) return null;
  ctx.fillStyle = "#FFFFFF";
  ctx.fillRect(0, 0, 1000, 750);
  return ctx;
}

const frame = "block w-full rounded-2xl border border-[#e2dcc8] bg-white";

/* ---------- смотрим чужой рисунок ---------- */
function CanvasWatch({ fetchCanvas, tick }: { fetchCanvas: (since: number, rev: number) => Promise<CanvasData>; tick: number }) {
  const ref = useRef<HTMLCanvasElement | null>(null);
  const since = useRef(0);
  const rev = useRef<number | null>(null);
  const last = useRef(new Map<string, [number, number]>());
  const busy = useRef(false);

  const pull = useCallback(async () => {
    if (busy.current) return;
    busy.current = true;
    try {
      const d = await fetchCanvas(since.current, rev.current ?? 0);
      const c = ref.current;
      if (!d || d.closed || d.error || !c || d.rev === undefined) return;
      let ctx = c.getContext("2d");
      if (!ctx) return;
      if (rev.current === null || d.rev !== rev.current) {
        ctx = whiten(c);
        if (!ctx) return;
        last.current.clear();
        since.current = 0;
        rev.current = d.rev;
      }
      for (const ch of d.chunks ?? []) paintChunk(ctx, ch, last.current);
      since.current = d.total ?? since.current;
    } finally {
      busy.current = false;
    }
  }, [fetchCanvas]);

  useEffect(() => {
    whiten(ref.current);
    void pull();
    const id = setInterval(() => void pull(), 1500);
    return () => clearInterval(id);
  }, [pull]);

  useEffect(() => {
    if (tick > 0) void pull();
  }, [tick, pull]);

  return <canvas ref={ref} width={1000} height={750} className={frame} style={{ aspectRatio: "4 / 3" }} />;
}

/* ---------- холст художника ---------- */
function DrawPad({
  roundKey, lang, onSend, onUndo, onClear,
}: {
  roundKey: string;
  lang: Lang;
  onSend: (chunks: Chunk[]) => Promise<void>;
  onUndo: () => Promise<void>;
  onClear: () => Promise<void>;
}) {
  const t = TX[lang];
  const ref = useRef<HTMLCanvasElement | null>(null);
  const [color, setColor] = useState(0);
  const [width, setWidth] = useState(1);
  const strokes = useRef<Chunk[]>([]);
  const cur = useRef<{ id: string; pending: number[]; first: boolean } | null>(null);
  const counter = useRef(0);
  const outbox = useRef<Chunk[]>([]);
  const sending = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastPt = useRef<[number, number] | null>(null);
  const colorRef = useRef(color);
  const widthRef = useRef(width);

  useEffect(() => {
    colorRef.current = color;
    widthRef.current = width;
  });
  useEffect(() => {
    whiten(ref.current);
  }, []);

  const pump = useCallback(async () => {
    if (sending.current) return;
    sending.current = true;
    try {
      while (outbox.current.length > 0) {
        const batch = outbox.current.splice(0, 30);
        await onSend(batch);
      }
    } finally {
      sending.current = false;
    }
  }, [onSend]);

  const flush = useCallback(() => {
    timer.current = null;
    const c = cur.current;
    if (!c || c.pending.length < 2) return;
    while (c.pending.length >= 2) {
      outbox.current.push({ id: c.id, c: colorRef.current, w: widthRef.current, p: c.pending.splice(0, 120) });
    }
    void pump();
  }, [pump]);

  function toUnits(e: React.PointerEvent<HTMLCanvasElement>): [number, number] {
    const r = ref.current!.getBoundingClientRect();
    return [
      Math.round(Math.max(0, Math.min(1000, ((e.clientX - r.left) / r.width) * 1000))),
      Math.round(Math.max(0, Math.min(750, ((e.clientY - r.top) / r.height) * 750))),
    ];
  }

  function down(e: React.PointerEvent<HTMLCanvasElement>) {
    e.preventDefault();
    ref.current?.setPointerCapture(e.pointerId);
    const [x, y] = toUnits(e);
    counter.current += 1;
    const id = `${roundKey}-${counter.current}`;
    cur.current = { id, pending: [x, y], first: true };
    lastPt.current = [x, y];
    strokes.current.push({ id, c: colorRef.current, w: widthRef.current, p: [x, y] });
    const ctx = ref.current?.getContext("2d");
    if (ctx) paintChunk(ctx, { id: id + "-dot", c: colorRef.current, w: widthRef.current, p: [x, y] }, new Map());
    if (!timer.current) timer.current = setTimeout(flush, 120);
  }

  function move(e: React.PointerEvent<HTMLCanvasElement>) {
    const c = cur.current;
    if (!c) return;
    e.preventDefault();
    const ctx = ref.current?.getContext("2d");
    const events = typeof e.nativeEvent.getCoalescedEvents === "function" ? e.nativeEvent.getCoalescedEvents() : [];
    const list = events.length ? events : [e.nativeEvent];
    const rect = ref.current!.getBoundingClientRect();
    for (const ev of list) {
      const x = Math.round(Math.max(0, Math.min(1000, ((ev.clientX - rect.left) / rect.width) * 1000)));
      const y = Math.round(Math.max(0, Math.min(750, ((ev.clientY - rect.top) / rect.height) * 750)));
      const prev = lastPt.current;
      if (prev && Math.abs(prev[0] - x) + Math.abs(prev[1] - y) < 3) continue;
      if (ctx && prev) paintChunk(ctx, { id: c.id, c: colorRef.current, w: widthRef.current, p: [x, y] }, new Map([[c.id, prev]]));
      lastPt.current = [x, y];
      c.pending.push(x, y);
      const s = strokes.current[strokes.current.length - 1];
      if (s) s.p.push(x, y);
    }
    if (!timer.current) timer.current = setTimeout(flush, 120);
  }

  function up() {
    if (!cur.current) return;
    if (timer.current) clearTimeout(timer.current);
    flush();
    cur.current = null;
    lastPt.current = null;
  }

  async function drain() {
    if (timer.current) clearTimeout(timer.current);
    flush();
    for (let i = 0; i < 50 && (sending.current || outbox.current.length > 0); i++) {
      await new Promise((r) => setTimeout(r, 60));
    }
  }

  async function undo() {
    await drain();
    strokes.current.pop();
    const ctx = whiten(ref.current);
    if (ctx) {
      const last = new Map<string, [number, number]>();
      for (const s of strokes.current) paintChunk(ctx, s, last);
    }
    await onUndo();
  }

  async function clear() {
    await drain();
    strokes.current = [];
    whiten(ref.current);
    await onClear();
  }

  return (
    <div>
      <canvas
        ref={ref}
        width={1000}
        height={750}
        className={frame + " touch-none"}
        style={{ aspectRatio: "4 / 3", touchAction: "none" }}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={up}
      />
      <div className="mt-3 flex flex-wrap items-center gap-2">
        {COLORS_DRAW.map((c, i) => (
          <button
            key={c}
            type="button"
            aria-label={i === 6 ? t.eraser : `color ${i}`}
            onClick={() => setColor(i)}
            className={"flex h-9 w-9 items-center justify-center rounded-full border-2 transition-all duration-500 " + (color === i ? "border-[#1b2431] scale-110" : "border-[#e2dcc8]")}
            style={{ background: c, touchAction: "manipulation" }}
          >
            {i === 6 && <Eraser size={16} className="text-[#8a8678]" />}
          </button>
        ))}
      </div>
      <div className="mt-2 flex items-center gap-2">
        {WIDTHS_DRAW.map((w, i) => (
          <button
            key={w}
            type="button"
            onClick={() => setWidth(i)}
            aria-label={`width ${i}`}
            className={"flex h-10 w-10 items-center justify-center rounded-full ring-2 transition-all duration-500 " + (width === i ? "bg-white ring-[#1b2431]" : "bg-[#f3efe2] ring-transparent")}
            style={{ touchAction: "manipulation" }}
          >
            <span className="rounded-full bg-[#1b2431]" style={{ width: 5 + i * 5, height: 5 + i * 5 }} />
          </button>
        ))}
        <button type="button" onClick={() => void undo()} className="ml-auto flex h-10 items-center gap-1.5 rounded-full bg-white px-3.5 text-[13px] font-semibold ring-1 ring-[#e2dcc8]" style={{ touchAction: "manipulation" }}>
          <Undo2 size={15} />
          {t.undo}
        </button>
        <button type="button" onClick={() => void clear()} className="flex h-10 items-center gap-1.5 rounded-full bg-white px-3.5 text-[13px] font-semibold ring-1 ring-[#e2dcc8]" style={{ touchAction: "manipulation" }}>
          <Trash2 size={15} />
          {t.clear}
        </button>
      </div>
    </div>
  );
}

function DTimer({ time, now, host }: { time: NonNullable<DrawViewData["time"]>; now: () => number; host: boolean }) {
  useTick(250);
  const n = now();
  const left = Math.max(0, Math.ceil((time.endAt - Math.max(n, time.startAt)) / 1000));
  const pct = Math.max(0, Math.min(100, ((time.endAt - Math.max(n, time.startAt)) / (time.total * 1000)) * 100));
  return (
    <>
      <span className={"flex items-center gap-1.5 font-extrabold " + (host ? "text-4xl" : "text-xl")}>
        <Clock size={host ? 30 : 18} />
        {left}
      </span>
      <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-[#ece6d3]" style={{ gridColumn: "1 / -1" }}>
        <div className="h-full rounded-full bg-[#ffc93c]" style={{ width: `${pct}%`, transition: "width 250ms linear" }} />
      </div>
    </>
  );
}

function Pre({ time, now, lang }: { time: NonNullable<DrawViewData["time"]>; now: () => number; lang: Lang }) {
  useTick(200);
  const n = Math.ceil((time.startAt - now()) / 1000);
  if (n <= 0) return null;
  return (
    <div className="absolute inset-0 z-10 flex flex-col items-center justify-center rounded-2xl bg-[#faf8f3]/95 text-center">
      <p className="text-lg font-semibold text-[#7a7466]">{TX[lang].ready}</p>
      <p className="mt-2 text-[96px] font-extrabold leading-none text-[#1b2431]">{n}</p>
    </div>
  );
}

export default function DrawView({
  v, now, lang, host, fetchCanvas, canvasTick, onGuess, onSend, onUndo, onClear,
}: {
  v: DrawViewData;
  now: () => number;
  lang: Lang;
  host: boolean;
  fetchCanvas: (since: number, rev: number) => Promise<CanvasData>;
  canvasTick: number;
  onGuess?: (text: string) => Promise<"ok" | "wrong" | "late" | "drawer" | "already">;
  onSend?: (chunks: Chunk[]) => Promise<void>;
  onUndo?: () => Promise<void>;
  onClear?: () => Promise<void>;
}) {
  const t = TX[lang];
  const [text, setText] = useState("");
  const [fb, setFb] = useState<"" | "wrong" | "right">("");
  const solvedIds = new Set((v.solved ?? []).map((s) => s.id));
  const soundV = useSoundVersion();
  const tStart = v.time?.startAt ?? 0;
  const tEnd = v.time?.endAt ?? 0;

  useEffect(() => {
    if (!host) return undefined;
    if (v.phase === "draw" && tStart) {
      const wait = Math.max(0, tStart - now());
      const id = setTimeout(() => music.play("draw", () => (now() - tStart) / Math.max(1, tEnd - tStart)), wait);
      return () => clearTimeout(id);
    }
    if (v.phase === "reveal") {
      music.stop();
      sfxs.reveal();
    } else if (v.phase === "podium") {
      music.stop();
      sfxs.fanfare();
    }
    return undefined;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [v.phase, v.round, host, soundV]);

  if (v.phase === "lobby") {
    if (host) return null;
    return (
      <div className="py-8 text-center">
        <GameAvatar avatar={v.me?.avatar ?? null} size={72} />
        <p className="mt-4 text-[15px] font-semibold text-[#5b5a50]">{v.me?.nickname}</p>
        <p className="mt-3 text-[15px] text-[#7a7466]">{t.lobby}</p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          {v.players.map((p) => <PlayerChip key={p.id} nickname={p.nickname} avatar={p.avatar} />)}
        </div>
      </div>
    );
  }

  if (v.phase === "podium") {
    const sorted = rank(v.players);
    const myRank = v.me ? sorted.findIndex((p) => p.id === v.me!.id) + 1 : 0;
    return (
      <div className="py-4">
        <h2 className={"text-center font-extrabold text-[#1b2431] " + (host ? "text-4xl" : "text-2xl")}>{t.final}</h2>
        {!host && myRank > 0 && <p className="mt-1 text-center text-[15px] font-semibold text-[#5b5a50]">{t.you}: {myRank}</p>}
        <div className="mt-6"><Podium top={sorted.slice(0, 3)} lang={lang} /></div>
        <div className="mx-auto mt-8 max-w-xl space-y-1.5">
          {sorted.map((p, i) => (
            <div key={p.id} className={"flex items-center gap-3 rounded-2xl bg-white px-3 py-2 ring-1 " + (v.me?.id === p.id ? "ring-[#ffc93c]" : "ring-[#ece6d3]")}>
              <span className="w-6 text-center font-extrabold text-[#1b2431]">{i + 1}</span>
              <GameAvatar avatar={p.avatar} size={32} />
              <span className="min-w-0 flex-1 truncate font-bold text-[#1b2431]">{p.nickname}</span>
              <span className="font-extrabold text-[#1b2431]">{p.score}</span>
            </div>
          ))}
        </div>
      </div>
    );
  }

  const time = v.time!;
  const roundKey = `r${v.round}`;
  const solvedPlayers = v.players.filter((p) => solvedIds.has(p.id));

  async function submit() {
    const val = text.trim();
    if (!val || !onGuess) return;
    const r = await onGuess(val);
    if (r === "ok") {
      setFb("right");
      sfxs.correct();
    } else if (r === "wrong") {
      setFb("wrong");
      sfxs.wrong();
    }
    setText("");
  }

  const header = (
    <div className="grid grid-cols-[1fr_auto] items-center text-[#1b2431]">
      <span className="flex items-center gap-2 text-[14px] font-bold uppercase tracking-[0.14em] text-[#9a6b00]">
        {t.round} {v.round + 1} / {v.rounds}
      </span>
      {v.phase === "draw" ? <DTimer time={time} now={now} host={host} /> : <span />}
    </div>
  );

  const drawerRow = v.drawer && (
    <div className="mt-3 flex items-center gap-2">
      <GameAvatar avatar={v.drawer.avatar} size={host ? 44 : 32} />
      <span className={"font-bold text-[#1b2431] " + (host ? "text-2xl" : "text-[15px]")}>
        {v.isDrawer ? t.youDraw : `${t.draws}: ${v.drawer.nickname}`}
      </span>
    </div>
  );

  /* ---------- раскрытие ---------- */
  if (v.phase === "reveal") {
    const sorted = rank(v.players);
    return (
      <div>
        {header}
        {drawerRow}
        <div className="mt-4 rounded-3xl bg-[#1b2431] p-5 text-center text-white">
          <p className="text-[12px] font-bold uppercase tracking-[0.16em] text-[#ffc93c]">{t.word}</p>
          <p className={"mt-1 font-extrabold " + (host ? "text-5xl" : "text-3xl")}>{v.word}</p>
        </div>
        <div className="relative mt-3">
          <CanvasWatch fetchCanvas={fetchCanvas} tick={canvasTick} />
        </div>
        <div className="mt-4 flex flex-wrap gap-2">
          {(v.solved ?? []).map((s) => {
            const p = v.players.find((x) => x.id === s.id);
            return p ? (
              <span key={s.id} className="inline-flex items-center gap-1.5 rounded-full bg-white py-1 pl-1 pr-3 text-[14px] font-bold ring-1 ring-[#ece6d3]">
                <GameAvatar avatar={p.avatar} size={28} />
                {p.nickname} <span className="text-[#2f7d5b]">+{s.points}</span>
              </span>
            ) : null;
          })}
          {(v.drawerPoints ?? 0) > 0 && v.drawer && (
            <span className="inline-flex items-center rounded-full bg-[#fff4d1] px-3 py-1.5 text-[14px] font-bold text-[#7a5600]">
              {t.drawerPts} {v.drawer.nickname} +{v.drawerPoints}
            </span>
          )}
        </div>
        <div className={"mt-5 space-y-2 " + (host ? "max-w-xl" : "")}>
          {sorted.slice(0, host ? 5 : 3).map((p, i) => (
            <div key={p.id} className="flex items-center gap-3 rounded-2xl bg-white px-3 py-2 ring-1 ring-[#ece6d3]">
              <span className="w-6 text-center text-lg font-extrabold">{i + 1}</span>
              <GameAvatar avatar={p.avatar} size={32} />
              <span className="min-w-0 flex-1 truncate font-bold">{p.nickname}</span>
              <span className="font-extrabold">{p.score}</span>
            </div>
          ))}
        </div>
      </div>
    );
  }

  /* ---------- рисуем и угадываем ---------- */
  return (
    <div>
      {header}
      {drawerRow}

      {v.isDrawer ? (
        <div className="mt-3 rounded-2xl bg-[#1b2431] px-4 py-3 text-white">
          <p className="text-[12px] font-bold uppercase tracking-[0.16em] text-[#ffc93c]">{t.draw}</p>
          <p className="text-2xl font-extrabold">{v.word}</p>
        </div>
      ) : (
        <p className={"mt-3 text-center font-extrabold tracking-[0.3em] text-[#1b2431] " + (host ? "text-4xl" : "text-2xl")}>{v.hint}</p>
      )}

      <div className="relative mt-3">
        <Pre time={time} now={now} lang={lang} />
        {v.isDrawer && onSend && onUndo && onClear ? (
          <DrawPad key={roundKey} roundKey={roundKey} lang={lang} onSend={onSend} onUndo={onUndo} onClear={onClear} />
        ) : (
          <CanvasWatch key={roundKey} fetchCanvas={fetchCanvas} tick={canvasTick} />
        )}
      </div>

      {!host && !v.isDrawer && (
        v.iSolved || fb === "right" ? (
          <div className="mt-4 flex items-center gap-3 rounded-2xl bg-[#2f7d5b] p-4 text-white">
            <span className="flex h-9 w-9 items-center justify-center rounded-full bg-white/20"><Check size={20} /></span>
            <p className="text-lg font-extrabold">{t.right}</p>
          </div>
        ) : (
          <div className="mt-4">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void submit();
              }}
              className="flex gap-2"
            >
              <input
                value={text}
                onChange={(e) => {
                  setText(e.target.value);
                  setFb("");
                }}
                placeholder={t.placeholder}
                maxLength={60}
                autoComplete="off"
                autoCorrect="off"
                className="h-12 min-w-0 flex-1 rounded-2xl border border-[#e2dcc8] bg-white px-4 text-[16px] font-semibold outline-none focus:border-[#1b2431]"
              />
              <button type="submit" className="flex h-12 items-center gap-1.5 rounded-2xl bg-[#1b2431] px-5 text-[15px] font-bold text-[#ffc93c]" style={{ touchAction: "manipulation" }}>
                <Send size={16} />
                {t.send}
              </button>
            </form>
            {fb === "wrong" && <p className="mt-2 text-[13px] font-semibold text-[#b94a3e]">{t.wrong}</p>}
          </div>
        )
      )}

      {host && (
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <span className="text-lg font-extrabold text-[#1b2431]">{t.solved}: {solvedPlayers.length} / {Math.max(0, v.players.length - 1)}</span>
          {solvedPlayers.map((p) => <PlayerChip key={p.id} nickname={p.nickname} avatar={p.avatar} />)}
        </div>
      )}
    </div>
  );
}