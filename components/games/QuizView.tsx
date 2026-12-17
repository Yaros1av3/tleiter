"use client";

import { useEffect } from "react";
import { Check, Clock, X } from "lucide-react";

import { OPTION_STYLES, TEAMS, useTick, type Lang } from "@/lib/gamesClient";
import { music, sfxs, useSoundVersion } from "@/lib/gameSound";
import { GameAvatar, PlayerChip, Podium, TeamBadge } from "@/components/games/GameParts";

export type QuizPlayer = { id: number; nickname: string; avatar: string | null; team: number | null; score: number };
export type QuizViewData = {
  serverNow: number;
  room: { code: string; type: "quiz"; status: string; mode: "solo" | "team"; host: string | null; teams: number };
  phase: "lobby" | "question" | "reveal" | "podium";
  me: { id: number; nickname: string; avatar: string | null; team: number | null } | null;
  total: number;
  q: number;
  players: QuizPlayer[];
  question?: { text: string; options: string[]; time: number; startAt: number; endAt: number };
  answeredCount?: number;
  answered?: boolean;
  correct?: number;
  dist?: number[];
  myChoice?: number;
  myPoints?: number;
  answeredIds?: number[];
};

const TX = {
  ru: {
    question: "Вопрос",
    ready: "Приготовьтесь",
    answered: "Ответ принят",
    waitOthers: "Ждём остальных",
    right: "Верно!",
    wrong: "Неверно",
    none: "Ты не успел ответить",
    place: "Твоё место",
    points: "очков",
    leaders: "Лидеры",
    teams: "Команды",
    final: "Итоги игры",
    answers: "Ответили",
    youIn: "Ты в игре",
    waitStart: "Ждём, пока ведущий начнёт",
    players: "Игроки",
    team: "Твоя команда",
    full: "Полный список",
    pts: "очк.",
  },
  de: {
    question: "Frage",
    ready: "Macht euch bereit",
    answered: "Antwort gespeichert",
    waitOthers: "Wir warten auf die anderen",
    right: "Richtig!",
    wrong: "Falsch",
    none: "Du warst zu langsam",
    place: "Dein Platz",
    points: "Punkte",
    leaders: "Spitze",
    teams: "Teams",
    final: "Ergebnis",
    answers: "Geantwortet",
    youIn: "Du bist dabei",
    waitStart: "Wir warten, bis es losgeht",
    players: "Spieler",
    team: "Dein Team",
    full: "Komplette Liste",
    pts: "Pkt.",
  },
};

/* Таймер живёт отдельно, чтобы кнопки ответов не перерисовывались каждые 200 мс */
function QTimer({ q, now, host }: { q: NonNullable<QuizViewData["question"]>; now: () => number; host: boolean }) {
  useTick(250);
  const n = now();
  const left = Math.max(0, Math.ceil((q.endAt - n) / 1000));
  const pct = Math.max(0, Math.min(100, ((q.endAt - Math.max(n, q.startAt)) / (q.time * 1000)) * 100));
  return (
    <>
      <span className={"flex items-center gap-1.5 font-extrabold " + (host ? "text-4xl" : "text-xl")}>
        <Clock size={host ? 30 : 18} />
        {left}
      </span>
      <div className="col-span-2 mt-2 h-2 w-full overflow-hidden rounded-full bg-[#ece6d3]" style={{ gridColumn: "1 / -1" }}>
        <div className="h-full rounded-full bg-[#ffc93c]" style={{ width: `${pct}%`, transition: "width 250ms linear" }} />
      </div>
    </>
  );
}

export const rank = (players: QuizPlayer[]) => [...players].sort((a, b) => b.score - a.score || a.nickname.localeCompare(b.nickname));

export function teamScores(players: QuizPlayer[], teams: number) {
  return Array.from({ length: teams }, (_, i) => {
    const m = players.filter((p) => p.team === i);
    return { team: i, members: m.length, score: m.length ? Math.round(m.reduce((s, p) => s + p.score, 0) / m.length) : 0 };
  }).sort((a, b) => b.score - a.score);
}

export default function QuizView({
  v,
  now,
  lang,
  host,
  onAnswer,
  sentQ,
}: {
  v: QuizViewData;
  now: () => number;
  lang: Lang;
  host: boolean;
  onAnswer?: (choice: number) => void;
  sentQ?: number | null;
}) {
  const soundV = useSoundVersion();
  const qStart = v.question?.startAt ?? 0;
  const qEnd = v.question?.endAt ?? 0;
  const myRight = v.phase === "reveal" && v.myChoice !== undefined && v.myChoice === v.correct;
  const myAnswered = v.phase === "reveal" && v.myChoice !== undefined && v.myChoice >= 0;

  useEffect(() => {
    const timers: ReturnType<typeof setTimeout>[] = [];
    if (host) {
      if (v.phase === "question" && qStart) {
        const wait = qStart - now();
        [3, 2, 1].forEach((n) => {
          const at = wait - n * 1000;
          if (at > -100) timers.push(setTimeout(() => sfxs.beep(false), Math.max(0, at)));
        });
        timers.push(setTimeout(() => music.play("question", () => (now() - qStart) / Math.max(1, qEnd - qStart)), Math.max(0, wait)));
      } else if (v.phase === "reveal") {
        music.stop();
        sfxs.reveal();
      } else if (v.phase === "podium") {
        music.stop();
        sfxs.fanfare();
      }
    } else if (v.phase === "reveal") {
      if (myRight) sfxs.correct();
      else if (myAnswered) sfxs.wrong();
    } else if (v.phase === "podium") {
      sfxs.fanfare();
    }
    return () => timers.forEach(clearTimeout);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [v.phase, v.q, host, soundV]);

  const preStart = v.phase === "question" && !!v.question && now() < v.question.startAt + 400;
  useTick(200, preStart);
  const t = TX[lang];
  const big = host ? "text-3xl md:text-5xl" : "text-xl";

  /* ---------- лобби ---------- */
  if (v.phase === "lobby") {
    if (host) return null; // у ведущего лобби рисует страница
    return (
      <div className="py-8 text-center">
        <GameAvatar avatar={v.me?.avatar ?? null} size={72} />
        <h2 className="mt-4 text-2xl font-extrabold text-[#1b2431]">{t.youIn}</h2>
        <p className="mt-1 text-[15px] font-semibold text-[#5b5a50]">{v.me?.nickname}</p>
        <p className="mt-4 text-[14px] text-[#7a7466]">{t.waitStart}</p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          {v.players.map((p) => (
            <PlayerChip key={p.id} nickname={p.nickname} avatar={p.avatar} team={null} />
          ))}
        </div>
      </div>
    );
  }

  /* ---------- вопрос ---------- */
  if (v.phase === "question" && v.question) {
    const q = v.question;
    const n = now();
    const toStart = Math.ceil((q.startAt - n) / 1000);
    if (toStart > 0) {
      return (
        <div className="py-16 text-center">
          <p className="text-[15px] font-bold uppercase tracking-[0.16em] text-[#9a6b00]">
            {t.question} {v.q + 1} / {v.total}
          </p>
          <p className="mt-6 text-[110px] font-extrabold leading-none text-[#1b2431] md:text-[160px]">{toStart}</p>
          <p className="mt-4 text-lg font-semibold text-[#7a7466]">{t.ready}</p>
        </div>
      );
    }

    return (
      <div>
        <div className="grid grid-cols-[1fr_auto] items-center text-[#1b2431]">
          <span className="text-[14px] font-bold uppercase tracking-[0.14em] text-[#9a6b00]">
            {t.question} {v.q + 1} / {v.total}
          </span>
          <QTimer q={q} now={now} host={host} />
        </div>

        <h2 className={`mt-5 font-extrabold leading-tight text-[#1b2431] ${big}`}>{q.text}</h2>

        {!host && (v.answered || sentQ === v.q) ? (
          <div className="mt-8 rounded-3xl bg-white p-6 text-center ring-1 ring-[#ece6d3]">
            <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-[#ffc93c] text-[#1b2431]">
              <Check size={28} />
            </span>
            <p className="mt-3 text-lg font-extrabold text-[#1b2431]">{t.answered}</p>
            <p className="mt-1 text-[14px] text-[#7a7466]">{t.waitOthers}</p>
          </div>
        ) : (
          <div className={"mt-5 grid gap-3 " + (host ? "grid-cols-2" : "grid-cols-1")}>
            {q.options.map((o, i) => (
              <button
                key={i}
                type="button"
                disabled={host}
                onClick={() => {
                  sfxs.tap();
                  onAnswer?.(i);
                }}
                className={"flex select-none items-center gap-3 rounded-2xl px-4 text-left font-bold " + (host ? "min-h-[110px] text-2xl md:text-3xl" : "min-h-[64px] text-[17px]")}
                style={{ background: OPTION_STYLES[i].bg, color: OPTION_STYLES[i].fg, touchAction: "manipulation", WebkitTapHighlightColor: "transparent" }}
              >
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/20 text-[16px] font-extrabold">{"ABCD"[i]}</span>
                <span className="min-w-0 break-words">{o}</span>
              </button>
            ))}
          </div>
        )}

        {host && (
          <p className="mt-5 text-center text-2xl font-extrabold text-[#1b2431]">
            {t.answers}: {v.answeredCount ?? 0} / {v.players.length}
          </p>
        )}
      </div>
    );
  }

  /* ---------- ответ ---------- */
  if (v.phase === "reveal" && v.question) {
    const q = v.question;
    const sorted = rank(v.players);
    const myRank = v.me ? sorted.findIndex((p) => p.id === v.me!.id) + 1 : 0;
    const me = v.me ? v.players.find((p) => p.id === v.me!.id) : null;
    const totalAns = (v.dist ?? []).reduce((a, b) => a + b, 0) || 1;

    return (
      <div>
        <span className="text-[14px] font-bold uppercase tracking-[0.14em] text-[#9a6b00]">
          {t.question} {v.q + 1} / {v.total}
        </span>
        <h2 className={`mt-2 font-extrabold leading-tight text-[#1b2431] ${host ? "text-2xl md:text-4xl" : "text-lg"}`}>{q.text}</h2>

        {!host && (
          <div
            className="mt-4 rounded-3xl p-5 text-center"
            style={{ background: v.myPoints ? "#2F7D5B" : "#1B2431", color: "#fff" }}
          >
            <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-white/20">
              {v.myPoints ? <Check size={26} /> : <X size={26} />}
            </span>
            <p className="mt-2 text-2xl font-extrabold">{v.myChoice === undefined ? t.none : v.myPoints ? t.right : t.wrong}</p>
            {v.myPoints ? <p className="text-lg font-bold text-[#ffc93c]">+{v.myPoints}</p> : null}
          </div>
        )}

        <div className={"mt-4 grid gap-3 " + (host ? "grid-cols-2" : "grid-cols-1")}>
          {q.options.map((o, i) => {
            const ok = i === v.correct;
            const count = v.dist?.[i] ?? 0;
            return (
              <div
                key={i}
                className={"relative overflow-hidden rounded-2xl px-4 transition-opacity duration-700 " + (host ? "min-h-[96px] py-3" : "py-3")}
                style={{ background: OPTION_STYLES[i].bg, color: OPTION_STYLES[i].fg, opacity: ok ? 1 : 0.35 }}
              >
                <div className="flex items-center gap-3">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white/20 text-[15px] font-extrabold">
                    {ok ? <Check size={18} /> : "ABCD"[i]}
                  </span>
                  <span className={"min-w-0 break-words font-bold " + (host ? "text-xl md:text-2xl" : "text-[16px]")}>{o}</span>
                  {host && <span className="ml-auto text-2xl font-extrabold">{count}</span>}
                </div>
                {host && <div className="mt-2 h-1.5 rounded-full bg-white/25"><div className="h-full rounded-full bg-white" style={{ width: `${(count / totalAns) * 100}%`, transition: "width 1000ms ease-out" }} /></div>}
              </div>
            );
          })}
        </div>

        {!host && me && (
          <p className="mt-5 text-center text-[15px] font-bold text-[#1b2431]">
            {t.place}: {myRank} · {me.score} {t.points}
          </p>
        )}

        {host && (
          <div className="mt-6 grid gap-5 md:grid-cols-2">
            <div>
              <h3 className="text-[13px] font-bold uppercase tracking-[0.14em] text-[#9a6b00]">{t.leaders}</h3>
              <div className="mt-2 space-y-2">
                {sorted.slice(0, 5).map((p, i) => (
                  <div key={p.id} className="flex items-center gap-3 rounded-2xl bg-white px-3 py-2 ring-1 ring-[#ece6d3]">
                    <span className="w-6 text-center text-xl font-extrabold text-[#1b2431]">{i + 1}</span>
                    <GameAvatar avatar={p.avatar} size={36} />
                    <span className="min-w-0 flex-1 truncate text-lg font-bold text-[#1b2431]">{p.nickname}</span>
                    <span className="text-lg font-extrabold text-[#1b2431]">{p.score}</span>
                  </div>
                ))}
              </div>
            </div>
            {v.room.mode === "team" && (
              <div>
                <h3 className="text-[13px] font-bold uppercase tracking-[0.14em] text-[#9a6b00]">{t.teams}</h3>
                <div className="mt-2 space-y-2">
                  {teamScores(v.players, v.room.teams).map((ts) => (
                    <div key={ts.team} className="flex items-center justify-between rounded-2xl px-4 py-3 text-white" style={{ background: TEAMS[ts.team].color }}>
                      <span className="text-lg font-extrabold">{lang === "ru" ? TEAMS[ts.team].ru : TEAMS[ts.team].de}</span>
                      <span className="text-lg font-extrabold">{ts.score}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    );
  }

  /* ---------- подиум ---------- */
  if (v.phase === "podium") {
    const sorted = rank(v.players);
    const myRank = v.me ? sorted.findIndex((p) => p.id === v.me!.id) + 1 : 0;
    const teams = v.room.mode === "team" ? teamScores(v.players, v.room.teams) : [];
    return (
      <div className="py-4">
        <h2 className={"text-center font-extrabold text-[#1b2431] " + (host ? "text-4xl" : "text-2xl")}>{t.final}</h2>
        {!host && myRank > 0 && <p className="mt-1 text-center text-[15px] font-semibold text-[#5b5a50]">{t.place}: {myRank}</p>}

        <div className="mt-6">
          <Podium top={sorted.slice(0, 3)} lang={lang} />
        </div>

        {teams.length > 0 && (
          <div className="mx-auto mt-8 max-w-xl space-y-2">
            <h3 className="text-[13px] font-bold uppercase tracking-[0.14em] text-[#9a6b00]">{t.teams}</h3>
            {teams.map((ts, i) => (
              <div key={ts.team} className="flex items-center justify-between rounded-2xl px-4 py-3 text-white" style={{ background: TEAMS[ts.team].color }}>
                <span className="text-lg font-extrabold">{i + 1}. {lang === "ru" ? TEAMS[ts.team].ru : TEAMS[ts.team].de}</span>
                <span className="text-lg font-extrabold">{ts.score}</span>
              </div>
            ))}
          </div>
        )}

        <div className="mx-auto mt-8 max-w-xl">
          <h3 className="text-[13px] font-bold uppercase tracking-[0.14em] text-[#9a6b00]">{t.full}</h3>
          <div className="mt-2 space-y-1.5">
            {sorted.map((p, i) => (
              <div key={p.id} className={"flex items-center gap-3 rounded-2xl bg-white px-3 py-2 ring-1 " + (v.me?.id === p.id ? "ring-[#ffc93c]" : "ring-[#ece6d3]")}>
                <span className="w-6 text-center font-extrabold text-[#1b2431]">{i + 1}</span>
                <GameAvatar avatar={p.avatar} size={32} />
                <span className="min-w-0 flex-1 truncate font-bold text-[#1b2431]">{p.nickname}</span>
                {p.team !== null && <TeamBadge team={p.team} lang={lang} />}
                <span className="font-extrabold text-[#1b2431]">{p.score}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  return null;
}