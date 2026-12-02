"use client";

import { useEffect, useRef, useState } from "react";
import { CalendarDays, Check, ChevronDown, MapPin, Pencil, UserCheck } from "lucide-react";

import { supabase } from "@/lib/supabase";

/**
 * Верхняя карточка лагеря: палатка с анимацией, отсчёт, кольцо готовности
 * (по реальным данным лагеря) и большая кнопка «Отметить» для заезда.
 */

const CSS = `
@keyframes ch-rise { from { opacity: 0; transform: translateY(16px); } to { opacity: 1; transform: none; } }
@keyframes ch-twinkle { 0%,100% { opacity: .25; } 50% { opacity: 1; } }
@keyframes ch-flame { 0%,100% { transform: scale(1,1) translateX(0); } 30% { transform: scale(.92,1.12) translateX(.6px); } 60% { transform: scale(1.06,.94) translateX(-.6px); } }
@keyframes ch-flag { 0%,100% { transform: skewY(0deg); } 50% { transform: skewY(-9deg); } }
@keyframes ch-ring { from { stroke-dashoffset: var(--len); } to { stroke-dashoffset: var(--off); } }
@keyframes ch-pulse { 0% { box-shadow: 0 0 0 0 rgba(255,201,60,.55); } 70% { box-shadow: 0 0 0 12px rgba(255,201,60,0); } 100% { box-shadow: 0 0 0 0 rgba(255,201,60,0); } }
@keyframes ch-glow { 0%,100% { opacity: .5; transform: scale(1); } 50% { opacity: .9; transform: scale(1.1); } }
@keyframes ch-open { from { opacity: 0; transform: translateY(-6px); } to { opacity: 1; transform: none; } }

.ch-card { animation: ch-rise .9s cubic-bezier(.22,.8,.3,1) both !important; }
.ch-item { animation: ch-rise .8s cubic-bezier(.22,.8,.3,1) both !important; animation-delay: var(--d,0ms) !important; }
.ch-star { animation: ch-twinkle 3.4s ease-in-out infinite; animation-delay: var(--sd,0s); }
.ch-flame { transform-box: fill-box; transform-origin: 50% 100%; animation: ch-flame 1.3s ease-in-out infinite; }
.ch-flag { transform-box: fill-box; transform-origin: 0 50%; animation: ch-flag 3.2s ease-in-out infinite; }
.ch-ring { animation: ch-ring 1.8s cubic-bezier(.22,.8,.3,1) .6s both; }
.ch-pulse { animation: ch-pulse 2.6s ease-out infinite; }
.ch-glow { animation: ch-glow 7s ease-in-out infinite; }
.ch-list > * { animation: ch-open .5s cubic-bezier(.22,.8,.3,1) both !important; animation-delay: calc(var(--k,0) * 60ms) !important; }

@media (prefers-reduced-motion: reduce) {
  .ch-card, .ch-item, .ch-ring, .ch-list > * { animation-duration: .01s !important; animation-delay: 0s !important; }
  .ch-star, .ch-flame, .ch-flag, .ch-pulse, .ch-glow { animation: none !important; }
}
`;

function Tent() {
  const stars = [
    [10, 9, 0], [28, 18, 0.8], [52, 7, 1.6], [96, 12, 0.4], [112, 24, 1.2], [78, 6, 2.1],
  ];
  return (
    <svg viewBox="0 0 130 84" className="h-[84px] w-[130px]" aria-hidden>
      {stars.map(([x, y, d], i) => (
        <circle key={i} className="ch-star" cx={x} cy={y} r="1.5" fill="#FFC93C" style={{ ["--sd" as string]: `${d}s` } as React.CSSProperties} />
      ))}
      {/* холм */}
      <path d="M0 84 V68 Q30 58 65 66 T130 62 V84 Z" fill="rgba(255,255,255,0.07)" />
      {/* палатка */}
      <path d="M26 74 L58 26 L90 74 Z" fill="#FFC93C" />
      <path d="M58 26 L90 74 L66 74 Z" fill="#FF9D3C" />
      <path d="M58 44 L47 74 H69 Z" fill="#1B2431" />
      {/* флажок */}
      <line x1="58" y1="26" x2="58" y2="12" stroke="#ffffff" strokeOpacity=".7" strokeWidth="1.5" />
      <path className="ch-flag" d="M58 12 L70 15.5 L58 19 Z" fill="#FFC93C" />
      {/* костёр */}
      <g transform="translate(104 74)">
        <path d="M-9 0 L9 -4 M-9 -4 L9 0" stroke="#7a5a2b" strokeWidth="2.4" strokeLinecap="round" />
        <path className="ch-flame" d="M0 -3 C-6 -8 -3 -15 0 -20 C3 -15 6 -8 0 -3 Z" fill="#FF9D3C" />
        <path className="ch-flame" d="M0 -3 C-3 -6 -1.5 -10 0 -13 C1.5 -10 3 -6 0 -3 Z" fill="#FFC93C" style={{ animationDelay: ".3s" }} />
      </g>
    </svg>
  );
}

function useCountUp(target: number | null) {
  const [v, setV] = useState(0);
  const raf = useRef<number | null>(null);

  useEffect(() => {
    if (target === null) return;
    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (reduce) {
      setV(target);
      return;
    }
    const from = performance.now() + 500;
    const dur = 1400;
    const tick = (now: number) => {
      const p = Math.max(0, Math.min(1, (now - from) / dur));
      setV(Math.round(target * (1 - Math.pow(1 - p, 3))));
      if (p < 1) raf.current = requestAnimationFrame(tick);
    };
    raf.current = requestAnimationFrame(tick);
    return () => {
      if (raf.current) cancelAnimationFrame(raf.current);
    };
  }, [target]);

  return v;
}

export default function CampHero({
  campId,
  title,
  theme,
  statusLabel,
  status,
  dateRange,
  place,
  hasDates,
  hasLocation,
  countdown,
  teamConfirmed,
  teamPending,
  programDays,
  programDaysFilled,
  canManage,
  onEdit,
  onOpenCheckin,
  isRu,
}: {
  campId: number;
  title: string;
  theme: string | null;
  statusLabel: string;
  status: "planning" | "open" | "running" | "done";
  dateRange: string;
  place: string;
  hasDates: boolean;
  hasLocation: boolean;
  countdown: number | null;
  teamConfirmed: number;
  teamPending: number;
  programDays: number;
  programDaysFilled: number;
  canManage: boolean;
  onEdit: () => void;
  onOpenCheckin: () => void;
  isRu: boolean;
}) {
  const t = (ru: string, de: string) => (isRu ? ru : de);
  const [open, setOpen] = useState(false);
  const [counts, setCounts] = useState<{ groups: number; cabins: number } | null>(null);
  const [reg, setReg] = useState<{ confirmed: number; arrived: number } | null>(null);

  useEffect(() => {
    let alive = true;

    (async () => {
      const [g, c] = await Promise.all([
        supabase.from("camp_groups").select("id", { count: "exact", head: true }).eq("camp_id", campId),
        supabase.from("camp_cabins").select("id", { count: "exact", head: true }).eq("camp_id", campId),
      ]);
      if (alive) setCounts({ groups: g.count ?? 0, cabins: c.count ?? 0 });

      try {
        const { data: sess } = await supabase.auth.getSession();
        const res = await fetch(`/api/camps/admin?camp_id=${campId}`, {
          headers: { Authorization: `Bearer ${sess.session?.access_token ?? ""}` },
          cache: "no-store",
        });
        if (!res.ok) return;
        const j = (await res.json()) as { registrations?: { status: string; arrived_at: string | null }[] };
        const confirmed = (j.registrations ?? []).filter((r) => r.status === "confirmed");
        if (alive) setReg({ confirmed: confirmed.length, arrived: confirmed.filter((r) => r.arrived_at).length });
      } catch {
        /* нет доступа к заявкам: пункты про подростков просто не показываем */
      }
    })();

    return () => {
      alive = false;
    };
  }, [campId]);

  const checks: { ok: boolean; label: string }[] = [
    { ok: hasDates && hasLocation, label: t("Даты и место указаны", "Termin und Ort festgelegt") },
    { ok: teamConfirmed > 0 && teamPending === 0, label: t("Команда подтверждена", "Team bestätigt") },
    { ok: programDays > 0 && programDaysFilled >= programDays, label: t("Программа на все дни", "Programm für alle Tage") },
  ];
  if (counts) checks.push({ ok: counts.groups > 0 && counts.cabins > 0, label: t("Отряды и домики созданы", "Gruppen und Häuser angelegt") });
  if (reg) checks.push({ ok: reg.confirmed > 0, label: t("Есть подтверждённые подростки", "Bestätigte Teens vorhanden") });

  const done = checks.filter((c) => c.ok).length;
  const ratio = checks.length ? done / checks.length : 0;
  const R = 26;
  const LEN = 2 * Math.PI * R;
  const OFF = LEN * (1 - ratio);

  const shown = useCountUp(countdown !== null && countdown > 0 ? countdown : null);
  const started = countdown !== null && countdown <= 0 && status !== "done";
  const hot = status === "running" || (countdown !== null && countdown <= 1 && status !== "done");

  const dayWord = isRu
    ? countdown !== null && countdown % 10 === 1 && countdown % 100 !== 11
      ? "день"
      : countdown !== null && [2, 3, 4].includes(countdown % 10) && ![12, 13, 14].includes(countdown % 100)
        ? "дня"
        : "дней"
    : countdown === 1
      ? "Tag"
      : "Tage";

  return (
    <section className="ch-card relative overflow-hidden rounded-[26px] bg-[#1b2431] p-5 text-white shadow-[0_16px_38px_rgba(27,36,49,0.18)]">
      <style>{CSS}</style>

      <div aria-hidden className="ch-glow pointer-events-none absolute -right-10 -top-12 h-44 w-44 rounded-full bg-[#FFC93C]/25 blur-3xl" />
      <div aria-hidden className="pointer-events-none absolute -bottom-16 -left-10 h-40 w-40 rounded-full bg-[#FF9D3C]/15 blur-3xl" />

      <div className="relative">
        <div className="ch-item flex items-center justify-between gap-2" style={{ ["--d" as string]: "80ms" }}>
          <span className="inline-block rounded-full bg-[#ffc93c] px-3 py-1 text-[11px] font-extrabold uppercase tracking-wide text-[#1b2431]">{statusLabel}</span>
          {canManage && (
            <button type="button" onClick={onEdit} className="flex h-8 items-center gap-1.5 rounded-full bg-white/15 px-3 text-[12px] font-semibold text-white">
              <Pencil size={13} />
              {t("Изменить", "Ändern")}
            </button>
          )}
        </div>

        <div className="ch-item mt-3 flex items-start justify-between gap-3" style={{ ["--d" as string]: "180ms" }}>
          <div className="min-w-0">
            <h2 className="text-[26px] font-extrabold leading-tight tracking-[-0.02em]">{title}</h2>
            {theme && <p className="mt-1 text-[15px] text-[#ffc93c]">{theme}</p>}
          </div>
        </div>

        <div className="ch-item mt-3" style={{ ["--d" as string]: "260ms" }}>
          <p className="flex items-center gap-2 text-[14px] text-white/80">
            <CalendarDays size={16} />
            {dateRange}
          </p>
          {place && (
            <p className="mt-1.5 flex items-center gap-2 text-[14px] text-white/80">
              <MapPin size={16} />
              {place}
            </p>
          )}
        </div>

        {/* палатка + отсчёт + кольцо */}
        <div className="ch-item mt-4 flex items-end justify-between gap-3" style={{ ["--d" as string]: "340ms" }}>
          <div className="min-w-0">
            {countdown !== null && countdown > 0 && (
              <div className="flex items-end gap-2">
                <span className="text-[48px] font-extrabold leading-none text-[#ffc93c] tabular-nums">{shown}</span>
                <span className="pb-1.5 text-[14px] leading-tight text-white/70">
                  {dayWord}
                  <br />
                  {t("до лагеря", "bis zum Camp")}
                </span>
              </div>
            )}
            {started && <p className="text-[18px] font-extrabold text-[#ffc93c]">{t("Лагерь уже идёт", "Das Camp läuft")}</p>}
            {status === "done" && <p className="text-[16px] font-bold text-white/70">{t("Лагерь завершён", "Camp beendet")}</p>}
          </div>
          <Tent />
        </div>

        {/* готовность */}
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          className="ch-item mt-4 flex w-full items-center gap-3 rounded-[18px] bg-white/[0.07] px-3.5 py-3 text-left transition-colors duration-500 hover:bg-white/[0.11]"
          style={{ ["--d" as string]: "440ms" }}
          aria-expanded={open}
        >
          <span className="relative h-[56px] w-[56px] shrink-0">
            <svg viewBox="0 0 64 64" className="h-full w-full -rotate-90">
              <circle cx="32" cy="32" r={R} fill="none" stroke="rgba(255,255,255,0.12)" strokeWidth="6" />
              <circle
                className="ch-ring"
                cx="32"
                cy="32"
                r={R}
                fill="none"
                stroke="#FFC93C"
                strokeWidth="6"
                strokeLinecap="round"
                strokeDasharray={LEN}
                strokeDashoffset={OFF}
                style={{ ["--len" as string]: LEN, ["--off" as string]: OFF } as React.CSSProperties}
              />
            </svg>
            <span className="absolute inset-0 flex items-center justify-center text-[13px] font-extrabold">{Math.round(ratio * 100)}%</span>
          </span>

          <span className="min-w-0 flex-1">
            <span className="block text-[14px] font-semibold">{t("Готовность к лагерю", "Camp-Bereitschaft")}</span>
            <span className="block text-[12px] text-white/55">
              {done} {t("из", "von")} {checks.length} {t("пунктов выполнено", "Punkten erledigt")}
            </span>
          </span>

          <ChevronDown size={18} className={"shrink-0 text-[#FFC93C] transition-transform duration-500 " + (open ? "rotate-180" : "")} />
        </button>

        {open && (
          <ul className="ch-list mt-2 space-y-1.5">
            {checks.map((c, i) => (
              <li key={c.label} style={{ ["--k" as string]: i } as React.CSSProperties} className="flex items-center gap-2.5 rounded-[14px] bg-white/[0.05] px-3 py-2 text-[13px]">
                <span className={"flex h-5 w-5 shrink-0 items-center justify-center rounded-full " + (c.ok ? "bg-[#FFC93C] text-[#1B2431]" : "border border-white/25")}>
                  {c.ok && <Check size={12} strokeWidth={3.2} />}
                </span>
                <span className={c.ok ? "text-white/90" : "text-white/55"}>{c.label}</span>
              </li>
            ))}
          </ul>
        )}

        {/* заезд */}
        {canManage && reg && reg.confirmed > 0 && status !== "done" && (
          <button
            type="button"
            onClick={onOpenCheckin}
            className={
              "ch-item mt-4 flex h-[64px] w-full items-center justify-center gap-3 rounded-full text-[16px] font-extrabold transition-shadow duration-500 " +
              (hot
                ? "ch-pulse bg-gradient-to-r from-[#FFC93C] to-[#FF9D3C] text-[#1B2431]"
                : "bg-white/10 text-white hover:bg-white/15")
            }
            style={{ ["--d" as string]: "540ms" }}
          >
            <UserCheck size={22} strokeWidth={2.2} />
            <span className="text-left leading-tight">
              {t("Отметить заезд", "Anreise markieren")}
              <span className={"block text-[12px] font-semibold " + (hot ? "text-[#1B2431]/70" : "text-white/55")}>
                {t("Приехали", "Angekommen")} {reg.arrived} {t("из", "von")} {reg.confirmed}
              </span>
            </span>
          </button>
        )}
      </div>
    </section>
  );
}