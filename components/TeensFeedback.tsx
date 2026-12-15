"use client";

import { useCallback, useEffect, useState, type ReactNode } from "react";
import { Bug, Check, ChevronRight, HelpCircle, Lightbulb, Loader2, MessageSquare, X } from "lucide-react";

import TeensHint from "@/components/TeensHint";

type Lang = "de" | "ru";
type Kind = "idea" | "bug" | "question";

const TX = {
  de: {
    cardTitle: "Schreib uns",
    cardSub: "Eine Idee oder etwas klappt nicht? Sag es uns.",
    sheetTitle: "Nachricht an das Team",
    hint: "Schreib, was du dir in der App wünschst oder was nicht funktioniert. Wir lesen jede Nachricht.",
    kinds: {
      idea: ["Idee", "Das wünsche ich mir"],
      bug: ["Fehler", "Etwas klappt nicht"],
      question: ["Frage", "Ich verstehe etwas nicht"],
    },
    placeholder: "Schreib hier …",
    send: "Senden",
    sending: "Wird gesendet",
    thanks: "Danke!",
    thanksSub: "Wir haben deine Nachricht bekommen.",
    close: "Schließen",
    again: "Noch eine schreiben",
    errEmpty: "Schreib bitte ein paar Worte.",
    errRate: "Du hast schon ein paar Nachrichten geschickt. Versuch es später nochmal.",
    errOther: "Das hat nicht geklappt. Bitte versuche es nochmal.",
    tabWrite: "Schreiben",
    tabInbox: "Vom Team",
    emptyInbox: "Noch keine Antworten oder Neuigkeiten.",
    yourMsg: "Deine Nachricht",
    replyFrom: "Antwort vom Team",
    news: "Neuigkeit",
    waiting: "Noch keine Antwort",
  },
  ru: {
    cardTitle: "Написать нам",
    cardSub: "Есть идея или что-то не работает? Расскажи.",
    sheetTitle: "Сообщение команде",
    hint: "Напиши, что ты хочешь видеть в приложении или что не работает. Мы читаем каждое сообщение.",
    kinds: {
      idea: ["Идея", "Хочу, чтобы было так"],
      bug: ["Ошибка", "Что-то не работает"],
      question: ["Вопрос", "Я чего-то не понял"],
    },
    placeholder: "Напиши здесь …",
    send: "Отправить",
    sending: "Отправляем",
    thanks: "Спасибо!",
    thanksSub: "Мы получили твоё сообщение.",
    close: "Закрыть",
    again: "Написать ещё",
    errEmpty: "Напиши хотя бы пару слов.",
    errRate: "Ты уже отправил несколько сообщений. Попробуй позже.",
    errOther: "Не получилось. Попробуй ещё раз.",
    tabWrite: "Написать",
    tabInbox: "От команды",
    emptyInbox: "Пока нет ответов и новостей.",
    yourMsg: "Твоё сообщение",
    replyFrom: "Ответ команды",
    news: "Новость",
    waiting: "Ответа пока нет",
  },
} as const;

type Mine = { id: number; kind: Kind; message: string; created_at: string; reply: string | null; replied_at: string | null; reply_seen: boolean };
type News = { id: number; title: string; body: string; created_at: string };

const ICONS = { idea: Lightbulb, bug: Bug, question: HelpCircle } as const;

export default function TeensFeedback({ lang }: { lang: Lang }) {
  const t = TX[lang];
  const [open, setOpen] = useState(false);
  const [kind, setKind] = useState<Kind>("idea");
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState("");
  const [tab, setTab] = useState<"write" | "inbox">("write");
  const [mine, setMine] = useState<Mine[]>([]);
  const [news, setNews] = useState<News[]>([]);
  const [seenNews, setSeenNews] = useState(0);

  const load = useCallback(async () => {
    try {
      const r = await fetch("/api/t/feedback", { cache: "no-store" });
      if (!r.ok) return;
      const d = (await r.json()) as { mine?: Mine[]; news?: News[] };
      setMine(d.mine ?? []);
      setNews(d.news ?? []);
    } catch {
      /* нет сети: просто без бейджа */
    }
  }, []);

  useEffect(() => {
    try {
      setSeenNews(Number(localStorage.getItem("teens-news-seen") || 0));
    } catch {
      /* ignore */
    }
    void load();
  }, [load]);

  const unread = mine.filter((m) => m.reply && !m.reply_seen).length + news.filter((n) => n.id > seenNews).length;

  async function openInbox() {
    setTab("inbox");
    await load();
    const top = news.reduce((a, n) => Math.max(a, n.id), 0);
    try {
      localStorage.setItem("teens-news-seen", String(top));
    } catch {
      /* ignore */
    }
    setSeenNews((v) => Math.max(v, top));
    void fetch("/api/t/feedback", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ seen: true }),
    });
  }

  const stamp = (iso: string) =>
    new Date(iso).toLocaleString(lang === "ru" ? "ru-RU" : "de-DE", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

  type Item = { key: string; at: string; node: ReactNode };
  const feed: Item[] = [
    ...mine
      .filter((m) => m.reply)
      .map((m) => ({
        key: "m" + m.id,
        at: m.replied_at ?? m.created_at,
        node: (
          <div className="rounded-2xl bg-white p-4 ring-1 ring-[#e9e3d3]">
            <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-[#9a6b00]">{t.replyFrom}</p>
            <p className="mt-1 whitespace-pre-wrap text-[15px] leading-6">{m.reply}</p>
            <p className="mt-3 border-l-2 border-[#ffc93c] pl-3 text-[12px] leading-5 text-[#8a8678]">
              {t.yourMsg}: {m.message}
            </p>
            <p className="mt-2 text-[11px] text-[#a09a88]">{stamp(m.replied_at ?? m.created_at)}</p>
          </div>
        ),
      })),
    ...news.map((n) => ({
      key: "n" + n.id,
      at: n.created_at,
      node: (
        <div className="rounded-2xl bg-[#1b2431] p-4 text-white">
          <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-[#ffc93c]">{t.news}</p>
          <p className="mt-1 text-[16px] font-extrabold leading-snug">{n.title}</p>
          <p className="mt-1 whitespace-pre-wrap text-[14px] leading-6 text-white/85">{n.body}</p>
          <p className="mt-2 text-[11px] text-white/50">{stamp(n.created_at)}</p>
        </div>
      ),
    })),
  ].sort((a, b) => (a.at < b.at ? 1 : -1));
  const waiting = mine.filter((m) => !m.reply).length;

  function close() {
    setTab("write");
    setOpen(false);
    // после отправки следующее открытие начинается с чистого листа
    if (sent) {
      setSent(false);
      setText("");
    }
    setError("");
  }

  async function send() {
    if (text.trim().length < 3) {
      setError(t.errEmpty);
      return;
    }

    setBusy(true);
    setError("");

    try {
      const response = await fetch("/api/t/feedback", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kind, message: text }),
      });

      if (response.ok) {
        setSent(true);
      } else if (response.status === 429) {
        setError(t.errRate);
      } else if (response.status === 422) {
        setError(t.errEmpty);
      } else {
        setError(t.errOther);
      }
    } catch {
      setError(t.errOther);
    }

    setBusy(false);
  }

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setOpen(true);
          if (unread > 0) void openInbox();
        }}
        className="tp-up mt-4 flex w-full items-center gap-3 rounded-[22px] border border-[#e9e3d3] bg-white p-4 text-left active:scale-[0.99]"
        style={{ animationDelay: "160ms" }}
      >
        <span className="relative flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#fff4d1] text-[#9a6b00]">
          <MessageSquare size={20} />
          {unread > 0 && (
            <span className="absolute -right-1.5 -top-1.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-red-500 px-1 text-[11px] font-bold text-white">
              {unread}
            </span>
          )}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-[15px] font-extrabold leading-tight">{t.cardTitle}</span>
          <span className="mt-0.5 block text-[12px] leading-4 text-[#8a8678]">{t.cardSub}</span>
        </span>
        <ChevronRight size={18} className="shrink-0 text-[#c4b377]" />
      </button>

      {open && (
        <div className="fixed inset-0 z-[90] flex items-end justify-center bg-black/40 sm:items-center" onClick={close}>
          <div
            className="tp-drop max-h-[92vh] w-full max-w-[520px] overflow-y-auto rounded-t-[28px] bg-[#faf8f3] p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] text-[#1b2431] sm:rounded-[28px]"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h2 className="text-[19px] font-extrabold tracking-[-0.02em]">{t.sheetTitle}</h2>
              <button
                type="button"
                aria-label={t.close}
                onClick={close}
                className="flex h-9 w-9 items-center justify-center rounded-full bg-white ring-1 ring-[#e9e3d3]"
              >
                <X size={17} />
              </button>
            </div>

            <div className="mt-4 grid grid-cols-2 gap-1.5 rounded-2xl bg-[#efe9d6] p-1">
              {(
                [
                  ["write", t.tabWrite, 0],
                  ["inbox", t.tabInbox, unread],
                ] as const
              ).map(([key, label, badge]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => (key === "inbox" ? void openInbox() : setTab("write"))}
                  className={"relative h-10 rounded-xl text-[14px] font-bold transition " + (tab === key ? "bg-white shadow-sm" : "text-[#8a8678]")}
                  style={{ touchAction: "manipulation" }}
                >
                  {label}
                  {badge > 0 && <span className="ml-1.5 rounded-full bg-red-500 px-1.5 py-0.5 text-[10px] font-bold text-white">{badge}</span>}
                </button>
              ))}
            </div>

            {tab === "inbox" ? (
              <div className="mt-4 space-y-3">
                {feed.length === 0 && <p className="py-8 text-center text-[14px] text-[#8a8678]">{t.emptyInbox}</p>}
                {feed.map((item) => (
                  <div key={item.key}>{item.node}</div>
                ))}
                {waiting > 0 && <p className="pt-1 text-center text-[12px] text-[#a09a88]">{t.waiting}: {waiting}</p>}
              </div>
            ) : sent ? (
              <div className="py-8 text-center">
                <span className="tp-pop mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-emerald-500 text-white">
                  <Check size={32} strokeWidth={3} />
                </span>
                <p className="mt-4 text-[22px] font-extrabold">{t.thanks}</p>
                <p className="mt-1 text-[14px] text-[#8a8678]">{t.thanksSub}</p>
                <div className="mt-6 space-y-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      setSent(false);
                      setText("");
                    }}
                    className="h-12 w-full rounded-2xl border border-[#1b2431]/20 bg-white text-[15px] font-bold"
                  >
                    {t.again}
                  </button>
                  <button
                    type="button"
                    onClick={close}
                    className="h-12 w-full rounded-2xl bg-[#1b2431] text-[15px] font-extrabold text-[#ffc93c]"
                  >
                    {t.close}
                  </button>
                </div>
              </div>
            ) : (
              <>
                <TeensHint id="feedback" lang={lang} text={t.hint} className="mt-4" />

                <div className="mt-4 grid grid-cols-3 gap-2">
                  {(Object.keys(ICONS) as Kind[]).map((key) => {
                    const Icon = ICONS[key];
                    const [label, sub] = t.kinds[key];
                    const on = kind === key;

                    return (
                      <button
                        key={key}
                        type="button"
                        onClick={() => setKind(key)}
                        className={
                          "flex flex-col items-center gap-1 rounded-2xl px-2 py-3 text-center transition active:scale-95 " +
                          (on ? "bg-[#1b2431] text-white" : "bg-white text-[#1b2431] ring-1 ring-[#e9e3d3]")
                        }
                      >
                        <span className={"flex h-9 w-9 items-center justify-center rounded-xl " + (on ? "bg-[#ffc93c] text-[#1b2431]" : "bg-[#fff4d1] text-[#9a6b00]")}>
                          <Icon size={18} />
                        </span>
                        <span className="text-[13px] font-extrabold leading-tight">{label}</span>
                        <span className={"text-[10.5px] leading-tight " + (on ? "text-white/65" : "text-[#8a8678]")}>{sub}</span>
                      </button>
                    );
                  })}
                </div>

                <textarea
                  value={text}
                  onChange={(event) => setText(event.target.value.slice(0, 1500))}
                  rows={5}
                  placeholder={t.placeholder}
                  className="mt-4 w-full resize-none rounded-2xl border border-[#eadfb8] bg-white p-4 text-[16px] leading-6 outline-none transition focus:border-[#1b2431] focus:ring-[3px] focus:ring-[#ffc93c]/50"
                />

                {error && <p className="mt-2 text-[13px] font-semibold text-red-600">{error}</p>}

                <button
                  type="button"
                  disabled={busy}
                  onClick={send}
                  className="mt-4 flex h-[52px] w-full items-center justify-center gap-2 rounded-2xl bg-[#1b2431] text-[16px] font-extrabold text-[#ffc93c] shadow-[0_6px_16px_rgba(27,36,49,0.22)] active:scale-[0.99] disabled:opacity-50"
                >
                  {busy ? <Loader2 size={18} className="animate-spin" /> : t.send}
                </button>
              </>
            )}
          </div>
        </div>
      )}
    </>
  );
}