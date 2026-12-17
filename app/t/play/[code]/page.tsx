"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { ArrowLeft, Loader2 } from "lucide-react";

import SoundToggle from "@/components/games/SoundToggle";
import DrawView, { type CanvasData, type Chunk, type DrawViewData } from "@/components/games/DrawView";
import MafiaView, { type MafiaViewData } from "@/components/games/MafiaView";
import QuizView, { type QuizViewData } from "@/components/games/QuizView";
import { GameAvatar } from "@/components/games/GameParts";
import { CHARACTERS } from "@/components/games/Characters";
import { AVATAR_COLORS, useGameRoom, type Lang, type Payload } from "@/lib/gamesClient";

type View = (QuizViewData | MafiaViewData | DrawViewData) & { phase: string; q?: number; round?: number };

const TX = {
  ru: {
    back: "Назад",
    join: "Войти в игру",
    nick: "Твой ник в игре",
    pick: "Выбери героя",
    taken: "Такой ник уже занят, придумай другой",
    started: "Игра уже началась, зайти нельзя",
    full: "В комнате нет мест",
    short: "Ник должен быть не короче 2 символов",
    fail: "Не получилось, попробуй ещё раз",
    closed: "Игра закончилась",
    disabled: "Сейчас игры закрыты",
    login: "Нужно войти в приложение",
    leave: "Выйти",
    quiz: "Квиз",
    mafia: "Мафия",
    draw: "Рисуй и угадывай",
    late: "Ответ не успел засчитаться",
  },
  de: {
    back: "Zurück",
    join: "Ins Spiel",
    nick: "Dein Spielname",
    pick: "Wähle deine Figur",
    taken: "Dieser Name ist vergeben",
    started: "Das Spiel läuft schon",
    full: "Der Raum ist voll",
    short: "Mindestens 2 Zeichen",
    fail: "Hat nicht geklappt, versuch es nochmal",
    closed: "Das Spiel ist vorbei",
    disabled: "Spiele sind gerade geschlossen",
    login: "Bitte in der App anmelden",
    leave: "Verlassen",
    quiz: "Quiz",
    mafia: "Mafia",
    draw: "Malen und Raten",
    late: "Antwort kam zu spät",
  },
};

export default function PlayPage() {
  const { code } = useParams<{ code: string }>();
  const router = useRouter();
  const [lang, setLang] = useState<Lang>("ru");
  const t = TX[lang];

  useEffect(() => {
    void fetch("/api/bc/me", { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => {
        if (d?.participant?.lang === "de" || d?.participant?.lang === "ru") setLang(d.participant.lang);
      })
      .catch(() => {});
  }, []);

  const [canvasTick, setCanvasTick] = useState(0);
  const { data, refresh, notify, now } = useGameRoom<View>(
    code,
    async () => {
      const r = await fetch(`/api/games/state?code=${code}`, { cache: "no-store" });
      return (await r.json()) as Payload<View>;
    },
    false,
    () => setCanvasTick((n) => n + 1),
  );
  const fetchCanvas = useCallback(async (since: number, rev: number) => {
    const r = await fetch(`/api/games/canvas?code=${code}&since=${since}&rev=${rev}`, { cache: "no-store" });
    return (await r.json()) as CanvasData;
  }, [code]);

  const [nick, setNick] = useState("");
  const [icon, setIcon] = useState<string>("angel");
  const [color, setColor] = useState(0);
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const [sentQ, setSentQ] = useState<number | null>(null);

  async function post(body: Record<string, unknown>) {
    const r = await fetch("/api/games/play", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code, ...body }),
    });
    return { ok: r.ok, data: (await r.json().catch(() => ({}))) as { error?: string } };
  }

  async function join() {
    setMsg("");
    const name = (nick || data?.nickname || "").trim();
    if (name.length < 2) return setMsg(t.short);
    setBusy(true);
    const r = await post({ action: "join", nickname: name, avatar: `${icon}:${color}` });
    setBusy(false);
    if (r.ok) {
      notify("tick");
      refresh();
    } else {
      setMsg(r.data.error === "nick_taken" ? t.taken : r.data.error === "started" ? t.started : r.data.error === "full" ? t.full : t.fail);
    }
  }

  async function answer(choice: number, q: number) {
    setSentQ(q); // сразу показываем «ответ принят», не дожидаясь сервера
    const r = await post({ action: "answer", choice });
    if (!r.ok && r.data.error === "late") {
      setSentQ(null);
      setMsg(t.late);
    }
    notify("ans");
    refresh();
  }

  async function act(action: "night" | "vote", target: number) {
    await post({ action, target });
    notify("ans");
    refresh();
  }

  async function guess(text: string) {
    const r = await fetch("/api/games/play", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code, action: "guess", text }),
    });
    const d = (await r.json().catch(() => ({}))) as { result?: "ok" | "wrong" | "late" | "drawer" | "already" };
    if (d.result === "ok") {
      notify("ans");
      refresh();
    }
    return d.result ?? "wrong";
  }

  const sendDraw = useCallback(async (chunks: Chunk[]) => {
    await post({ action: "draw", chunks });
    notify("canvas");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [code, notify]);
  const undoDraw = useCallback(async () => {
    await post({ action: "undo" });
    notify("canvas");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [code, notify]);
  const clearDraw = useCallback(async () => {
    await post({ action: "clear" });
    notify("canvas");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [code, notify]);

  async function leave() {
    await post({ action: "leave" });
    notify("tick");
    router.push("/t");
  }

  const wrap = (children: React.ReactNode) => (
    <main className="min-h-screen bg-[#faf8f3] px-4 pb-48 pt-5 text-[#1b2431]">
      <div className="mx-auto max-w-md">{children}</div>
    </main>
  );

  if (!data) return wrap(<div className="flex justify-center py-20"><Loader2 className="animate-spin" /></div>);

  const message = (text: string, withLogin = false) =>
    wrap(
      <div className="py-20 text-center">
        <p className="text-lg font-bold">{text}</p>
        <Link href={withLogin ? "/t" : "/t"} className="mt-5 inline-block rounded-full bg-[#1b2431] px-6 py-2.5 text-[14px] font-bold text-[#ffc93c]">{t.back}</Link>
      </div>,
    );

  if (data.error === "auth") return message(t.login, true);
  if (data.closed) return message(t.closed);
  if (data.disabled) return message(t.disabled);

  /* ---------- вход в комнату ---------- */
  if (data.needJoin) {
    return wrap(
      <>
        <Link href="/t" className="mb-4 flex items-center gap-1.5 text-[13px] font-semibold text-[#6f6a5c]"><ArrowLeft size={15} />{t.back}</Link>
        <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#9a6b00]">{data.room?.type === "mafia" ? t.mafia : data.room?.type === "draw" ? t.draw : t.quiz}</p>
        <div className="mt-4 flex justify-center"><GameAvatar avatar={`${icon}:${color}`} size={76} /></div>

        <label className="mt-6 block text-[13px] font-bold text-[#5b5a50]">{t.nick}</label>
        <input
          value={nick || data.nickname || ""}
          onChange={(e) => setNick(e.target.value)}
          maxLength={16}
          className="mt-1.5 w-full rounded-2xl border border-[#e2dcc8] bg-white px-4 py-3 text-[17px] font-bold outline-none focus:border-[#1b2431]"
        />

        <p className="mt-5 text-[13px] font-bold text-[#5b5a50]">{t.pick}</p>
        <div className="mt-2 grid grid-cols-4 gap-2.5">
          {CHARACTERS.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => setIcon(c.id)}
              style={{ touchAction: "manipulation" }}
              className={"flex flex-col items-center gap-1 rounded-2xl p-1.5 ring-2 transition-all duration-500 " + (icon === c.id ? "bg-white ring-[#1b2431]" : "ring-transparent")}
            >
              <GameAvatar avatar={`${c.id}:${color}`} size={58} />
              <span className="text-[11px] font-bold text-[#5b5a50]">{lang === "ru" ? c.ru : c.de}</span>
            </button>
          ))}
        </div>
        <div className="mt-3 flex gap-2.5">
          {AVATAR_COLORS.map((c, i) => (
            <button key={i} type="button" aria-label={`color ${i}`} onClick={() => setColor(i)} className={"h-7 w-7 rounded-full ring-2 ring-offset-2 ring-offset-[#faf8f3] transition-all duration-500 " + (color === i ? "ring-[#1b2431]" : "ring-transparent")} style={{ background: c.bg }} />
          ))}
        </div>

        <div className="sticky bottom-[108px] z-30 -mx-4 mt-5 bg-[#faf8f3]/95 px-4 pb-2 pt-3 backdrop-blur">
          {msg && <p className="mb-2 rounded-xl bg-red-50 px-3 py-2 text-[13px] font-semibold text-red-700">{msg}</p>}
          <button type="button" onClick={join} disabled={busy} style={{ touchAction: "manipulation" }} className="flex h-14 w-full items-center justify-center gap-2 rounded-full bg-[#ffc93c] text-[17px] font-extrabold shadow-[0_6px_18px_rgba(27,36,49,0.18)] disabled:opacity-50">
            {busy && <Loader2 size={18} className="animate-spin" />}
            {t.join}
          </button>
        </div>
      </>,
    );
  }

  const v = data.view;
  if (!v) return wrap(<div className="flex justify-center py-20"><Loader2 className="animate-spin" /></div>);

  return wrap(
    <>
      <div className="mb-3 flex items-center justify-between">
        <Link href="/t" className="flex items-center gap-1.5 text-[13px] font-semibold text-[#6f6a5c]"><ArrowLeft size={15} />{t.back}</Link>
        <SoundToggle lang={lang} compact />
        {v.phase === "lobby" ? (
          <button type="button" onClick={leave} className="text-[13px] font-semibold text-[#6f6a5c]">{t.leave}</button>
        ) : (
          <span className="rounded-full bg-[#1b2431] px-3 py-1 text-[12px] font-extrabold tracking-[0.12em] text-[#ffc93c]">{v.room.code}</span>
        )}
      </div>
      {msg && <p className="mb-3 rounded-xl bg-[#fff4d1] px-3 py-2 text-[13px] font-semibold text-[#7a5600]">{msg}</p>}
      {v.room.type === "draw" ? (
        <DrawView v={v as DrawViewData} now={now} lang={lang} host={false} fetchCanvas={fetchCanvas} canvasTick={canvasTick} onGuess={guess} onSend={sendDraw} onUndo={undoDraw} onClear={clearDraw} />
      ) : v.room.type === "quiz" ? (
        <QuizView v={v as QuizViewData} now={now} lang={lang} host={false} sentQ={sentQ} onAnswer={(c) => { setMsg(""); void answer(c, (v as QuizViewData).q); }} />
      ) : (
        <MafiaView v={v as MafiaViewData} now={now} lang={lang} host={false} onNight={(id) => void act("night", id)} onVote={(id) => void act("vote", id)} />
      )}
    </>,
  );
}