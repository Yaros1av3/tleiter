"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { ArrowLeft, Loader2, Play, SkipForward, Users, X } from "lucide-react";

import { useLanguage } from "@/components/LanguageProvider";
import MafiaView, { type MafiaViewData } from "@/components/games/MafiaView";
import SoundToggle from "@/components/games/SoundToggle";
import { music, useSoundVersion } from "@/lib/gameSound";
import DrawView, { type CanvasData, type DrawViewData } from "@/components/games/DrawView";
import QuizView, { type QuizViewData } from "@/components/games/QuizView";
import { PlayerChip } from "@/components/games/GameParts";
import { useGameRoom, type Payload } from "@/lib/gamesClient";
import { bcCall } from "@/lib/bcAdminClient";

type View = (QuizViewData | MafiaViewData | DrawViewData) & { phase: string; q?: number; round?: number };
const MAFIA_MIN = 5;

export default function HostGamePage() {
  const { code } = useParams<{ code: string }>();
  const { language } = useLanguage();
  const lang = language === "ru" ? "ru" : "de";
  const t = (ru: string, de: string) => (lang === "ru" ? ru : de);
  const [busy, setBusy] = useState(false);
  const [confirmClose, setConfirmClose] = useState(false);

  const [canvasTick, setCanvasTick] = useState(0);
  const { data, refresh, notify, now } = useGameRoom<View>(
    code,
    async () => (await bcCall<Payload<View>>("GET", `/api/games/state?code=${code}`)).data as Payload<View>,
    true,
    () => setCanvasTick((n) => n + 1),
  );
  const fetchCanvas = useCallback(
    async (since: number, rev: number) =>
      (await bcCall<CanvasData>("GET", `/api/games/canvas?code=${code}&since=${since}&rev=${rev}`)).data as CanvasData,
    [code],
  );

  async function act(action: string, extra: Record<string, unknown> = {}) {
    setBusy(true);
    await bcCall("POST", "/api/games/host", { action, code, ...extra });
    notify("tick");
    refresh();
    setBusy(false);
  }

  const v = data?.view;
  const soundV = useSoundVersion();
  const hostPhase = v?.phase;
  const hostType = v?.room?.type;

  /* музыка в лобби у ведущего; в самих играх музыку ведут их экраны */
  useEffect(() => {
    if (hostPhase === "lobby") music.play("lobby");
    else if (hostType === "mafia") music.stop();
  }, [hostPhase, hostType, soundV]);
  useEffect(() => () => music.stop(), []);

  if (!data) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#faf8f3]">
        <Loader2 className="animate-spin text-[#1b2431]" />
      </main>
    );
  }

  if (data.error === "auth") {
    return (
      <main className="flex min-h-screen flex-col items-center justify-center gap-3 bg-[#faf8f3] px-6 text-center text-[#1b2431]">
        <p className="text-lg font-bold">{t("Войди в приложение как служитель", "Bitte als Mitarbeiter anmelden")}</p>
        <Link href="/login" className="rounded-full bg-[#1b2431] px-5 py-2.5 text-[14px] font-bold text-[#ffc93c]">{t("Войти", "Anmelden")}</Link>
      </main>
    );
  }

  if (data.closed || !v) {
    return (
      <main className="flex min-h-screen flex-col items-center justify-center gap-3 bg-[#faf8f3] px-6 text-center text-[#1b2431]">
        <p className="text-lg font-bold">{t("Игра закрыта", "Das Spiel ist beendet")}</p>
        <Link href="/rsvp?tab=games" className="rounded-full bg-[#1b2431] px-5 py-2.5 text-[14px] font-bold text-[#ffc93c]">{t("К играм", "Zu den Spielen")}</Link>
      </main>
    );
  }

  const isQuiz = v.room.type === "quiz";
  const isDraw = v.room.type === "draw";
  const players = v.players as { id: number; nickname: string; avatar: string | null }[];
  const phase = v.phase;

  /* кнопки управления по этапам */
  let main: { label: string; action: string; disabled?: boolean } | null = null;
  if (phase === "lobby") {
    const need = isQuiz ? 1 : isDraw ? 2 : MAFIA_MIN;
    main = { label: t("Начать игру", "Spiel starten"), action: "start", disabled: players.length < need };
  } else if (isQuiz) {
    const qv = v as QuizViewData;
    if (phase === "question") main = { label: t("Показать ответ", "Antwort zeigen"), action: "reveal" };
    else if (phase === "reveal") main = { label: qv.q + 1 >= qv.total ? t("Итоги игры", "Ergebnis") : t("Следующий вопрос", "Nächste Frage"), action: "next" };
  } else if (isDraw) {
    const dv = v as DrawViewData;
    if (phase === "draw") main = { label: t("Показать слово", "Wort zeigen"), action: "reveal" };
    else if (phase === "reveal") main = { label: dv.round + 1 >= dv.rounds ? t("Итоги игры", "Ergebnis") : t("Дальше", "Weiter"), action: "next" };
  } else if (phase !== "over") {
    const labels: Record<string, string> = {
      roles: t("Начать ночь", "Nacht beginnen"),
      night: t("Закончить ночь", "Nacht beenden"),
      day: t("К голосованию", "Zur Abstimmung"),
      vote: t("Подвести итог", "Abstimmung auswerten"),
    };
    main = { label: labels[phase] ?? "", action: "next" };
  }

  const finished = phase === "podium" || phase === "over";


  return (
    <main className="min-h-screen bg-[#faf8f3] px-4 pb-52 pt-5 md:pb-32 text-[#1b2431]">
      <div className="mx-auto max-w-5xl">
        <div className="mb-4 flex items-center justify-between gap-3">
          <Link href="/rsvp?tab=games" className="flex items-center gap-1.5 text-[13px] font-semibold text-[#6f6a5c]">
            <ArrowLeft size={15} />
            {t("К играм", "Zu den Spielen")}
          </Link>
          <div className="flex items-center gap-2">
            <SoundToggle lang={lang} />
            <span className="rounded-full bg-[#1b2431] px-4 py-1.5 text-[14px] font-extrabold tracking-[0.12em] text-[#ffc93c]">{v.room.code}</span>
          </div>
        </div>

        {phase === "lobby" ? (
          <div className="text-center">
            <p className="text-[13px] font-bold uppercase tracking-[0.16em] text-[#9a6b00]">{isQuiz ? t("Квиз", "Quiz") : isDraw ? t("Рисуй и угадывай", "Malen und Raten") : t("Мафия", "Mafia")}</p>
            <h1 className="mt-2 text-3xl font-extrabold md:text-5xl">{t("Заходите в игру", "Kommt ins Spiel")}</h1>
            <p className="mx-auto mt-3 max-w-xl text-lg text-[#5b5a50] md:text-2xl">
              {t("Открой приложение, вкладка «Игры», и нажми на эту игру.", "App öffnen, Tab „Spiele“, dieses Spiel antippen.")}
            </p>
            <p className="mt-6 text-[80px] font-extrabold leading-none tracking-[0.1em] md:text-[120px]">{v.room.code}</p>
            <p className="mt-8 flex items-center justify-center gap-2 text-xl font-bold">
              <Users size={22} />
              {players.length}
              {!isQuiz && !isDraw && <span className="text-[15px] font-semibold text-[#7a7466]">({t("нужно минимум", "mindestens")} {MAFIA_MIN})</span>}
            </p>
            <div className="mt-4 flex flex-wrap justify-center gap-2.5">
              {players.map((p) => (
                <span key={p.id} className="inline-flex items-center gap-1">
                  <PlayerChip nickname={p.nickname} avatar={p.avatar} size={40} />
                  <button type="button" onClick={() => act("kick", { player_id: p.id })} aria-label="kick" className="flex h-7 w-7 items-center justify-center rounded-full bg-white text-[#8a8678] ring-1 ring-[#ece6d3]">
                    <X size={14} />
                  </button>
                </span>
              ))}
            </div>
          </div>
        ) : isDraw ? (
          <DrawView v={v as DrawViewData} now={now} lang={lang} host fetchCanvas={fetchCanvas} canvasTick={canvasTick} />
        ) : isQuiz ? (
          <QuizView v={v as QuizViewData} now={now} lang={lang} host />
        ) : (
          <MafiaView v={v as MafiaViewData} now={now} lang={lang} host />
        )}
      </div>

      <div className="fixed inset-x-0 bottom-[96px] z-40 border-t md:bottom-0 border-[#ece6d3] bg-[#faf8f3]/95 px-4 py-3 backdrop-blur">
        <div className="mx-auto flex max-w-5xl items-center gap-3">
          {confirmClose ? (
            <>
              <span className="min-w-0 flex-1 text-[14px] font-semibold">{t("Закрыть игру для всех?", "Spiel für alle beenden?")}</span>
              <button type="button" onClick={() => setConfirmClose(false)} className="h-11 rounded-full bg-white px-5 text-[14px] font-semibold ring-1 ring-[#e2dcc8]">{t("Нет", "Nein")}</button>
              <button type="button" onClick={() => act("close")} className="h-11 rounded-full bg-[#b94a3e] px-5 text-[14px] font-bold text-white">{t("Закрыть", "Beenden")}</button>
            </>
          ) : (
            <>
              <button type="button" onClick={() => (finished ? act("close") : setConfirmClose(true))} className="h-12 rounded-full bg-white px-5 text-[14px] font-semibold ring-1 ring-[#e2dcc8]">
                {finished ? t("Закрыть", "Schließen") : t("Завершить", "Beenden")}
              </button>
              {!isQuiz && !isDraw && (phase === "day" || phase === "vote") && (
                <button type="button" disabled={busy} onClick={() => act("skipvote")} className="h-12 rounded-full bg-white px-4 text-[14px] font-semibold ring-1 ring-[#e2dcc8]">
                  {t("Без голосования", "Ohne Abstimmung")}
                </button>
              )}
              {(isQuiz ? phase === "question" || phase === "reveal" : isDraw && (phase === "draw" || phase === "reveal")) && (
                <button type="button" disabled={busy} onClick={() => act("finish")} className="h-12 rounded-full bg-white px-5 text-[14px] font-semibold ring-1 ring-[#e2dcc8]">
                  {t("К итогам", "Zum Ergebnis")}
                </button>
              )}
              {main && (
                <button
                  type="button"
                  disabled={busy || main.disabled}
                  onClick={() => act(main!.action)}
                  className="ml-auto flex h-12 items-center gap-2 rounded-full bg-[#ffc93c] px-7 text-[16px] font-extrabold text-[#1b2431] transition-opacity duration-500 disabled:opacity-40"
                >
                  {busy ? <Loader2 size={18} className="animate-spin" /> : main.action === "start" ? <Play size={18} /> : <SkipForward size={18} />}
                  {main.label}
                </button>
              )}
            </>
          )}
        </div>
      </div>
    </main>
  );
}