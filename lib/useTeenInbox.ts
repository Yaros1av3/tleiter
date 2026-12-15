"use client";

import { useCallback, useEffect, useState } from "react";

export type InboxMine = {
  id: number;
  kind: "idea" | "bug" | "question";
  message: string;
  created_at: string;
  reply: string | null;
  replied_at: string | null;
  reply_seen: boolean;
};
export type InboxNews = { id: number; title: string; body: string; created_at: string };

const KEY = "teens-news-seen";
const EVENT = "teen-inbox-changed";

function readSeen() {
  try {
    return Number(localStorage.getItem(KEY) || 0);
  } catch {
    return 0;
  }
}

/* Ответы и новости от команды: общий счётчик для кнопки «Я» и для окна сообщений */
export function useTeenInbox() {
  const [mine, setMine] = useState<InboxMine[]>([]);
  const [news, setNews] = useState<InboxNews[]>([]);
  const [seenNews, setSeenNews] = useState(0);

  const load = useCallback(async () => {
    setSeenNews(readSeen());
    try {
      const r = await fetch("/api/t/feedback", { cache: "no-store" });
      if (!r.ok) return null;
      const d = (await r.json()) as { mine?: InboxMine[]; news?: InboxNews[] };
      setMine(d.mine ?? []);
      setNews(d.news ?? []);
      return d;
    } catch {
      return null;
    }
  }, []);

  useEffect(() => {
    void load();
    const timer = setInterval(() => void load(), 60_000);
    const onVisible = () => {
      if (document.visibilityState === "visible") void load();
    };
    const onChanged = () => void load();
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener(EVENT, onChanged);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener(EVENT, onChanged);
    };
  }, [load]);

  const unread = mine.filter((m) => m.reply && !m.reply_seen).length + news.filter((n) => n.id > seenNews).length;

  /* подросток открыл «От команды»: всё прочитано */
  const markSeen = useCallback(async () => {
    const d = await load();
    const list = d?.news ?? news;
    const top = list.reduce((a, n) => Math.max(a, n.id), 0);
    try {
      localStorage.setItem(KEY, String(top));
    } catch {
      /* ignore */
    }
    setSeenNews(top);
    setMine((m) => m.map((x) => (x.reply ? { ...x, reply_seen: true } : x)));
    try {
      await fetch("/api/t/feedback", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ seen: true }),
      });
    } catch {
      /* ignore */
    }
    window.dispatchEvent(new Event(EVENT));
  }, [load, news]);

  return { mine, news, unread, load, markSeen };
}