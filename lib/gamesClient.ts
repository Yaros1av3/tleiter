"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { supabase } from "@/lib/supabase";

/* Состояние комнаты на экране: мгновенные сигналы через Supabase Realtime (broadcast)
   плюс подстраховка запросом раз в 3 секунды, если связь на телефоне пропала. */

export type Payload<V> = {
  view?: V;
  closed?: boolean;
  needJoin?: boolean;
  disabled?: boolean;
  room?: { code: string; type: "quiz" | "mafia" | "draw"; status: string; mode: string };
  nickname?: string;
  error?: string;
};

export function useGameRoom<V extends { phase: string; q?: number; round?: number; serverNow: number }>(
  code: string,
  fetcher: () => Promise<Payload<V>>,
  isHost: boolean,
  onCanvas?: () => void,
) {
  const [data, setData] = useState<Payload<V> | null>(null);
  const offset = useRef(0);
  const inflight = useRef(false);
  const pending = useRef(false);
  const last = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const chan = useRef<ReturnType<typeof supabase.channel> | null>(null);
  const key = useRef("");
  const fetcherRef = useRef(fetcher);
  const runRef = useRef<() => void>(() => {});
  const canvasRef = useRef<(() => void) | undefined>(onCanvas);

  useEffect(() => {
    fetcherRef.current = fetcher;
    canvasRef.current = onCanvas;
  });

  const run = useCallback(async () => {
    inflight.current = true;
    try {
      const res = await fetcherRef.current();
      if (res?.view) offset.current = res.view.serverNow - Date.now();
      setData(res);
      if (isHost && res?.view) {
        const k = `${res.view.phase}|${res.view.q ?? ""}|${res.view.round ?? ""}`;
        if (key.current && key.current !== k) chan.current?.send({ type: "broadcast", event: "tick", payload: {} });
        key.current = k;
      }
    } catch {
      /* сеть моргнула: следующий опрос всё поправит */
    } finally {
      inflight.current = false;
      last.current = Date.now();
      if (pending.current) {
        pending.current = false;
        setTimeout(() => runRef.current(), 400);
      }
    }
  }, [isHost]);

  useEffect(() => {
    runRef.current = () => void run();
  }, [run]);

  const refresh = useCallback(() => {
    if (inflight.current) {
      pending.current = true;
      return;
    }
    if (timer.current) return;
    const wait = Math.max(0, last.current + 400 - Date.now());
    timer.current = setTimeout(() => {
      timer.current = null;
      void run();
    }, wait);
  }, [run]);

  useEffect(() => {
    refresh();
    const poll = setInterval(() => {
      if (document.visibilityState === "visible") refresh();
    }, 3000);
    const vis = () => {
      if (document.visibilityState === "visible") refresh();
    };
    document.addEventListener("visibilitychange", vis);

    const ch = supabase.channel(`game-${code}`, { config: { broadcast: { self: false } } });
    ch.on("broadcast", { event: "tick" }, () => refresh());
    ch.on("broadcast", { event: "canvas" }, () => canvasRef.current?.());
    if (isHost) ch.on("broadcast", { event: "ans" }, () => refresh());
    ch.subscribe();
    chan.current = ch;

    return () => {
      clearInterval(poll);
      document.removeEventListener("visibilitychange", vis);
      if (timer.current) clearTimeout(timer.current);
      timer.current = null;
      void supabase.removeChannel(ch);
      chan.current = null;
    };
  }, [code, isHost, refresh]);

  const notify = useCallback((event: "tick" | "ans" | "canvas") => {
    chan.current?.send({ type: "broadcast", event, payload: {} });
  }, []);

  const now = useCallback(() => Date.now() + offset.current, []);
  return { data, refresh, notify, now };
}

/* перерисовывать экран несколько раз в секунду (таймеры) */
export function useTick(ms = 200, enabled = true) {
  const [, set] = useState(0);
  useEffect(() => {
    if (!enabled) return;
    const id = setInterval(() => set((x) => x + 1), ms);
    return () => clearInterval(id);
  }, [ms, enabled]);
}

/* ---------- общие описания ---------- */
export const COLORS_DRAW = ["#1B2431", "#D94B4B", "#3B6EA5", "#2F7D5B", "#FFC93C", "#8A5A2B", "#FFFFFF"];
export const WIDTHS_DRAW = [5, 12, 26];

export const AVATAR_ICONS = ["anchor", "bird", "ship", "mountain", "sun", "moon", "crown", "flame", "star", "shield", "sprout", "heart", "zap", "trophy", "gem", "compass"] as const;

export const AVATAR_COLORS = [
  { bg: "#FFC93C", fg: "#1B2431" },
  { bg: "#FF9D3C", fg: "#1B2431" },
  { bg: "#1B2431", fg: "#FFC93C" },
  { bg: "#3B6EA5", fg: "#FFFFFF" },
  { bg: "#2F7D5B", fg: "#FFFFFF" },
  { bg: "#C2557A", fg: "#FFFFFF" },
  { bg: "#7A5AA6", fg: "#FFFFFF" },
  { bg: "#B94A3E", fg: "#FFFFFF" },
];

export const TEAMS = [
  { ru: "Ковчег", de: "Arche", color: "#3B6EA5" },
  { ru: "Маяк", de: "Leuchtturm", color: "#FF9D3C" },
  { ru: "Якорь", de: "Anker", color: "#2F7D5B" },
  { ru: "Голубь", de: "Taube", color: "#7A5AA6" },
];

export const OPTION_STYLES = [
  { bg: "#1B2431", fg: "#FFFFFF" },
  { bg: "#FF9D3C", fg: "#1B2431" },
  { bg: "#FFC93C", fg: "#1B2431" },
  { bg: "#3B6EA5", fg: "#FFFFFF" },
];

export type Lang = "ru" | "de";