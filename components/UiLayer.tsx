"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { Check, TriangleAlert, Info } from "lucide-react";

import { getServerState, getState, subscribe } from "@/lib/ui";

/* ---------- заставка при запуске с экрана «Домой» ---------- */
function Splash() {
  const [show, setShow] = useState(false);

  useEffect(() => {
    try {
      const standalone =
        window.matchMedia("(display-mode: standalone)").matches ||
        (navigator as Navigator & { standalone?: boolean }).standalone === true;
      if (!standalone || window.sessionStorage.getItem("tlight-splash")) return;
      window.sessionStorage.setItem("tlight-splash", "1");
    } catch {
      return;
    }
    setShow(true);
    const t = setTimeout(() => setShow(false), 1750);
    return () => clearTimeout(t);
  }, []);

  if (!show) return null;

  return createPortal(
    <div
      className="splash fixed inset-0 z-[300] flex flex-col items-center justify-center bg-[#1b2431]"
      aria-hidden="true"
    >
      <div className="splash-glow absolute h-72 w-72 rounded-full bg-[#ffc93c]/25 blur-3xl" />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/tlite-logo.png"
        alt=""
        width={116}
        height={116}
        className="splash-logo relative h-[116px] w-[116px] rounded-[30px] shadow-2xl"
      />
      <div className="splash-text relative mt-6 text-center">
        <div className="text-[28px] font-extrabold tracking-[-0.03em] text-white">TLight</div>
        <div className="mt-1 text-[12px] font-semibold tracking-[0.18em] text-[#ffc93c]">TEAM WORKSPACE</div>
      </div>
    </div>,
    document.body,
  );
}

/* ---------- лёгкая вибрация при нажатии (Android) ---------- */
function useHaptics() {
  useEffect(() => {
    if (typeof navigator === "undefined" || !("vibrate" in navigator)) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let last = 0;
    const onDown = (e: PointerEvent) => {
      const el = (e.target as HTMLElement | null)?.closest("button, a[class*='rounded']") as HTMLButtonElement | null;
      if (!el || el.disabled) return;
      const now = Date.now();
      if (now - last < 60) return;
      last = now;
      navigator.vibrate(8);
    };
    document.addEventListener("pointerdown", onDown, { passive: true });
    return () => document.removeEventListener("pointerdown", onDown);
  }, []);
}

export default function UiLayer() {
  const { toasts, confirm } = useSyncExternalStore(subscribe, getState, getServerState);
  const [mounted, setMounted] = useState(false);

  useEffect(() => setMounted(true), []);
  useHaptics();

  useEffect(() => {
    if (!confirm) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") confirm.resolve(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [confirm]);

  if (!mounted) return null;

  return (
    <>
      <Splash />
      {createPortal(
        <>
          {/* уведомления */}
          <div className="pointer-events-none fixed inset-x-0 bottom-[96px] z-[260] flex flex-col items-center gap-2 px-4">
            {toasts.map((t) => (
              <div
                key={t.id}
                role="status"
                className={`toast pointer-events-auto flex max-w-[420px] items-center gap-3 rounded-full bg-[#1b2431] py-2.5 pl-2.5 pr-5 text-[14px] font-semibold text-white shadow-[0_10px_30px_rgba(27,36,49,0.35)] ${t.leaving ? "leaving" : ""}`}
              >
                <span
                  className={`check-circle flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${
                    t.kind === "success" ? "bg-[#ffc93c] text-[#1b2431]" : t.kind === "error" ? "bg-[#ff6b5e] text-white" : "bg-white/15 text-white"
                  }`}
                >
                  {t.kind === "success" ? (
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                      <path className="check-path" d="M5 12.5l4.5 4.5L19 7.5" />
                    </svg>
                  ) : t.kind === "error" ? (
                    <TriangleAlert size={16} />
                  ) : (
                    <Info size={16} />
                  )}
                </span>
                <span className="leading-snug">{t.text}</span>
              </div>
            ))}
          </div>

          {/* окно подтверждения */}
          {confirm && (
            <div className="sheet-backdrop fixed inset-0 z-[280] flex items-center justify-center bg-[#1b2431]/45 p-6 backdrop-blur-sm" onClick={() => confirm.resolve(false)}>
              <div
                role="alertdialog"
                aria-modal="true"
                className="dialog-card w-full max-w-[340px] rounded-[26px] bg-white p-5 shadow-2xl"
                onClick={(e) => e.stopPropagation()}
              >
                <div className={`mb-3 flex h-11 w-11 items-center justify-center rounded-full ${confirm.danger ? "bg-[#ffe9e6] text-[#e5483a]" : "bg-[#fff4d1] text-[#9a6b00]"}`}>
                  {confirm.danger ? <TriangleAlert size={20} /> : <Check size={20} />}
                </div>
                <p className="text-[16px] font-bold leading-snug text-[#1b2431]">{confirm.text}</p>
                <div className="mt-5 grid grid-cols-2 gap-2.5 no-stagger">
                  <button type="button" onClick={() => confirm.resolve(false)} className="h-12 rounded-full bg-[#f3efe2] text-[14px] font-bold text-[#5b5a50]">
                    {confirm.cancelText}
                  </button>
                  <button
                    type="button"
                    autoFocus
                    onClick={() => confirm.resolve(true)}
                    className={`h-12 rounded-full text-[14px] font-bold ${confirm.danger ? "bg-[#e5483a] text-white" : "bg-[#1b2431] text-[#ffc93c]"}`}
                  >
                    {confirm.confirmText}
                  </button>
                </div>
              </div>
            </div>
          )}
        </>,
        document.body,
      )}
    </>
  );
}