"use client";

import { useEffect, useState } from "react";
import { HandHeart } from "lucide-react";

/**
 * Карточка «Сегодня» на главной.
 * Приветствие по времени суток и отсчёт до ближайшего служения.
 * Карточки служений рисуются снаружи и приходят как children.
 */

const CSS = `
@keyframes td-rise { from { opacity: 0; transform: translateY(16px); } to { opacity: 1; transform: none; } }
@keyframes td-glow { 0%,100% { opacity: .55; transform: scale(1); } 50% { opacity: .9; transform: scale(1.12); } }
@keyframes td-ring { from { stroke-dashoffset: var(--len); } to { stroke-dashoffset: var(--off); } }
@keyframes td-wave { 0%,100% { transform: rotate(0); } 20% { transform: rotate(14deg); } 40% { transform: rotate(-8deg); } 60% { transform: rotate(10deg); } 80% { transform: rotate(0); } }

.td-card { animation: td-rise .9s cubic-bezier(.22,.8,.3,1) both !important; }
.td-glow { animation: td-glow 7s ease-in-out infinite; }
.td-ring { animation: td-ring 1.6s cubic-bezier(.22,.8,.3,1) .5s both; }
.td-wave { display: inline-block; transform-origin: 70% 70%; animation: td-wave 2.4s ease-in-out 1.1s 1; }
.td-item { animation: td-rise .8s cubic-bezier(.22,.8,.3,1) both !important; animation-delay: var(--d,0ms) !important; }

@media (prefers-reduced-motion: reduce) {
  .td-card, .td-item, .td-ring, .td-wave { animation-duration: .01s !important; animation-delay: 0s !important; }
  .td-glow { animation: none !important; }
}
`;

function greeting(hour: number, isRu: boolean) {
  if (hour < 5) return isRu ? "Доброй ночи" : "Gute Nacht";
  if (hour < 11) return isRu ? "Доброе утро" : "Guten Morgen";
  if (hour < 17) return isRu ? "Добрый день" : "Guten Tag";
  if (hour < 22) return isRu ? "Добрый вечер" : "Guten Abend";
  return isRu ? "Доброй ночи" : "Gute Nacht";
}

function dayWord(n: number, isRu: boolean) {
  if (!isRu) return n === 1 ? "Tag" : "Tage";
  const m10 = n % 10;
  const m100 = n % 100;
  if (m10 === 1 && m100 !== 11) return "день";
  if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return "дня";
  return "дней";
}

function parseDate(s: string) {
  return new Date(`${s}T00:00:00`);
}

export default function TodayCard({
  isRu,
  firstName,
  nextDate,
  nextTime,
  iServe,
  notInPlan,
  children,
}: {
  isRu: boolean;
  firstName?: string | null;
  nextDate: string | null; // YYYY-MM-DD
  nextTime?: string | null;
  iServe: boolean;
  notInPlan?: boolean;
  children?: React.ReactNode;
}) {
  const [now, setNow] = useState<Date | null>(null);

  useEffect(() => {
    setNow(new Date());
    const id = window.setInterval(() => setNow(new Date()), 60_000);
    return () => window.clearInterval(id);
  }, []);

  const hello = now ? greeting(now.getHours(), isRu) : isRu ? "Привет" : "Hallo";

  const dateLine = now
    ? now.toLocaleDateString(isRu ? "ru-RU" : "de-DE", {
        weekday: "long",
        day: "numeric",
        month: "long",
      })
    : "";

  let daysLeft: number | null = null;
  if (nextDate && now) {
    const start = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    daysLeft = Math.round((parseDate(nextDate).getTime() - start) / 86_400_000);
  }

  // кольцо: сколько недели прошло до ближайшего служения (7 дней = пусто)
  const R = 26;
  const LEN = 2 * Math.PI * R;
  const progress = daysLeft === null ? 0 : Math.max(0, Math.min(1, 1 - daysLeft / 7));
  const OFF = LEN * (1 - progress);

  const when = nextDate
    ? `${parseDate(nextDate).toLocaleDateString(isRu ? "ru-RU" : "de-DE", {
        weekday: "short",
        day: "numeric",
        month: "long",
      })}${nextTime ? ` · ${nextTime}` : ""}`
    : null;

  const sub = when
    ? `${iServe ? (isRu ? "Ты служишь" : "Du dienst") : isRu ? "Ближайшее служение" : "Nächster Dienst"}: ${when}`
    : notInPlan
      ? isRu
        ? "Пока ты не стоишь в плане служений"
        : "Du bist aktuell nicht im Dienstplan eingeteilt"
      : null;

  return (
    <section className="mt-4" aria-label={isRu ? "Сегодня" : "Heute"}>
      <style>{CSS}</style>

      <div className="td-card relative overflow-hidden rounded-[26px] bg-[#1B2431] p-5 text-white shadow-[0_16px_38px_rgba(27,36,49,0.18)]">
        <div
          aria-hidden
          className="td-glow pointer-events-none absolute -right-10 -top-12 h-44 w-44 rounded-full bg-[#FFC93C]/25 blur-3xl"
        />
        <div
          aria-hidden
          className="pointer-events-none absolute -bottom-16 -left-10 h-40 w-40 rounded-full bg-[#FF9D3C]/15 blur-3xl"
        />

        <div className="td-item relative flex items-start justify-between gap-3" style={{ ["--d" as string]: "100ms" }}>
          <div className="min-w-0">
            <div className="text-[11px] font-semibold uppercase tracking-[0.14em] text-white/45">
              {dateLine}
            </div>

            <div className="mt-1.5 text-[24px] font-bold leading-tight tracking-[-0.035em]">
              {hello}
              {firstName ? (
                <>
                  , <span className="text-[#FFC93C]">{firstName}</span>
                </>
              ) : null}{" "}
              <span className="td-wave" aria-hidden>
                <HandHeart size={20} strokeWidth={2} className="inline text-[#FFC93C]" />
              </span>
            </div>

            {sub && (
              <div className="td-item mt-2 text-[13px] font-medium text-white/60" style={{ ["--d" as string]: "250ms" }}>
                {sub}
              </div>
            )}
          </div>

          {daysLeft !== null && (
            <div className="relative h-[64px] w-[64px] shrink-0">
              <svg viewBox="0 0 64 64" className="h-full w-full -rotate-90">
                <circle cx="32" cy="32" r={R} fill="none" stroke="rgba(255,255,255,0.12)" strokeWidth="5" />
                <circle
                  className="td-ring"
                  cx="32"
                  cy="32"
                  r={R}
                  fill="none"
                  stroke="#FFC93C"
                  strokeWidth="5"
                  strokeLinecap="round"
                  strokeDasharray={LEN}
                  strokeDashoffset={OFF}
                  style={{ ["--len" as string]: LEN, ["--off" as string]: OFF } as React.CSSProperties}
                />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center leading-none">
                {daysLeft <= 0 ? (
                  <span className="text-[11px] font-bold text-[#FFC93C]">{isRu ? "сегодня" : "heute"}</span>
                ) : (
                  <>
                    <span className="text-[19px] font-extrabold">{daysLeft}</span>
                    <span className="mt-0.5 text-[9px] font-semibold text-white/55">{dayWord(daysLeft, isRu)}</span>
                  </>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {children}
    </section>
  );
}