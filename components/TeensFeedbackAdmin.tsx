"use client";

import { useCallback, useEffect, useState } from "react";
import { Bug, Check, HelpCircle, Lightbulb, Loader2, Megaphone, MessageSquare, RotateCcw, Send, Trash2, X } from "lucide-react";

import { supabase } from "@/lib/supabase";
import { useLanguage } from "@/components/LanguageProvider";
import { bcCall } from "@/lib/bcAdminClient";

type Kind = "idea" | "bug" | "question";

type Row = {
  id: number;
  first_name: string;
  last_name: string;
  kind: Kind;
  message: string;
  reply: string | null;
  status: "new" | "done";
  created_at: string;
};

const KIND_ICON = { idea: Lightbulb, bug: Bug, question: HelpCircle } as const;

/* Для служителей: сообщения подростков из приложения (кнопка со счётчиком новых) */
export default function TeensFeedbackAdmin() {
  const { language } = useLanguage();
  const isRu = language === "ru";
  const t = (ru: string, de: string) => (isRu ? ru : de);

  const [rows, setRows] = useState<Row[]>([]);
  const [open, setOpen] = useState(false);
  const [filter, setFilter] = useState<"new" | "done">("new");
  const [failed, setFailed] = useState(false);
  const [drafts, setDrafts] = useState<Record<number, string>>({});
  const [sendingId, setSendingId] = useState<number | null>(null);
  const [note, setNote] = useState("");
  const [bOpen, setBOpen] = useState(false);
  const [bTitle, setBTitle] = useState("");
  const [bBody, setBBody] = useState("");
  const [bBusy, setBBusy] = useState(false);

  async function sendReply(row: Row) {
    const text = (drafts[row.id] ?? "").trim();
    if (!text) return;
    setSendingId(row.id);
    const { ok } = await bcCall("POST", "/api/teens-reply", { id: row.id, reply: text });
    setSendingId(null);
    if (!ok) {
      setNote(t("Не удалось отправить ответ.", "Antwort konnte nicht gesendet werden."));
      return;
    }
    setNote(t("Ответ отправлен, подросток получит уведомление.", "Antwort gesendet, der Teen bekommt eine Benachrichtigung."));
    setDrafts((d) => ({ ...d, [row.id]: "" }));
    setRows((list) => list.map((r) => (r.id === row.id ? { ...r, reply: text, status: "done" } : r)));
  }

  async function sendBroadcast() {
    if (!bTitle.trim() || !bBody.trim()) return;
    if (!window.confirm(t("Отправить всем подросткам с кабинетом?", "An alle Teens mit Konto senden?"))) return;
    setBBusy(true);
    const { ok, data } = await bcCall<{ pushed?: number }>("POST", "/api/teens-broadcast", { title: bTitle, body: bBody });
    setBBusy(false);
    if (!ok) {
      setNote(t("Не удалось отправить рассылку.", "Rundnachricht konnte nicht gesendet werden."));
      return;
    }
    setNote(t(`Рассылка отправлена. Уведомлений: ${data?.pushed ?? 0}.`, `Gesendet. Benachrichtigungen: ${data?.pushed ?? 0}.`));
    setBTitle("");
    setBBody("");
    setBOpen(false);
  }

  const load = useCallback(async () => {
    const { data, error } = await supabase
      .from("teen_feedback")
      .select("id, first_name, last_name, kind, message, reply, status, created_at")
      .order("created_at", { ascending: false })
      .limit(200);

    if (error) {
      console.error("teen_feedback:", error.message);
      setFailed(true);
      return;
    }

    setFailed(false);
    setRows((data ?? []) as Row[]);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const kindLabel = (k: Kind) => (k === "idea" ? t("Идея", "Idee") : k === "bug" ? t("Ошибка", "Fehler") : t("Вопрос", "Frage"));

  async function setStatus(row: Row, status: "new" | "done") {
    setRows((list) => list.map((r) => (r.id === row.id ? { ...r, status } : r)));
    const { error } = await supabase.from("teen_feedback").update({ status }).eq("id", row.id);
    if (error) void load();
  }

  async function remove(row: Row) {
    if (!window.confirm(t("Удалить сообщение?", "Nachricht löschen?"))) return;
    setRows((list) => list.filter((r) => r.id !== row.id));
    const { error } = await supabase.from("teen_feedback").delete().eq("id", row.id);
    if (error) void load();
  }

  const fresh = rows.filter((r) => r.status === "new").length;
  const shown = rows.filter((r) => r.status === filter);

  const date = (iso: string) =>
    new Date(iso).toLocaleString(isRu ? "ru-RU" : "de-DE", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setOpen(true);
          void load();
        }}
        aria-label={t("Сообщения подростков", "Nachrichten der Teens")}
        className="relative mr-2 flex h-10 w-10 items-center justify-center rounded-full bg-white text-neutral-700 shadow-sm ring-1 ring-neutral-200 transition active:scale-95"
      >
        <MessageSquare size={17} />
        {fresh > 0 && (
          <span className="absolute -right-1 -top-1 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-red-500 px-1 text-[10px] font-bold text-white">
            {fresh}
          </span>
        )}
      </button>

      {open && (
        <div className="fixed inset-0 z-[200] flex items-end justify-center bg-black/40 sm:items-center" onClick={() => setOpen(false)}>
          <div
            className="max-h-[88vh] w-full max-w-[560px] overflow-y-auto rounded-t-[28px] bg-white p-5 pb-8 sm:rounded-[28px]"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h2 className="text-[19px] font-bold tracking-[-0.02em]">{t("Сообщения подростков", "Nachrichten der Teens")}</h2>
              <button type="button" onClick={() => setOpen(false)} className="flex h-9 w-9 items-center justify-center rounded-full bg-neutral-100">
                <X size={17} />
              </button>
            </div>

            <button
              type="button"
              onClick={() => setBOpen(!bOpen)}
              className="mt-4 flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-[#1B2431] text-[14px] font-bold text-[#FFC93C]"
            >
              <Megaphone size={16} />
              {t("Написать всем подросткам", "An alle Teens schreiben")}
            </button>

            {bOpen && (
              <div className="mt-3 rounded-2xl bg-neutral-50 p-4">
                <input
                  value={bTitle}
                  onChange={(e) => setBTitle(e.target.value.slice(0, 80))}
                  placeholder={t("Заголовок", "Titel")}
                  className="h-11 w-full rounded-xl border border-neutral-200 bg-white px-3 text-[15px] outline-none focus:border-neutral-900"
                />
                <textarea
                  value={bBody}
                  onChange={(e) => setBBody(e.target.value.slice(0, 1500))}
                  rows={4}
                  placeholder={t("Текст сообщения", "Nachricht")}
                  className="mt-2 w-full resize-none rounded-xl border border-neutral-200 bg-white p-3 text-[15px] outline-none focus:border-neutral-900"
                />
                <p className="mt-1 text-[11px] text-neutral-400">
                  {t("Придёт всем подросткам с кабинетом: уведомлением и записью в кабинете.", "Geht an alle Teens mit Konto: als Benachrichtigung und im Konto.")}
                </p>
                <button
                  type="button"
                  disabled={bBusy || !bTitle.trim() || !bBody.trim()}
                  onClick={sendBroadcast}
                  className="mt-3 flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#FFC93C] text-[14px] font-bold text-[#1B2431] disabled:opacity-40"
                >
                  {bBusy ? <Loader2 size={16} className="animate-spin" /> : <Send size={15} />}
                  {t("Отправить", "Senden")}
                </button>
              </div>
            )}

            {note && <p className="mt-3 rounded-xl bg-emerald-50 p-3 text-[13px] font-semibold text-emerald-800">{note}</p>}

            <div className="mt-4 grid grid-cols-2 gap-1.5 rounded-2xl bg-neutral-100 p-1">
              {(
                [
                  ["new", t("Новые", "Neu"), rows.filter((r) => r.status === "new").length],
                  ["done", t("Готово", "Erledigt"), rows.filter((r) => r.status === "done").length],
                ] as const
              ).map(([key, label, count]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setFilter(key)}
                  className={`h-9 rounded-xl text-[13px] font-semibold transition ${filter === key ? "bg-white shadow-sm" : "text-neutral-500"}`}
                >
                  {label} · {count}
                </button>
              ))}
            </div>

            {failed && (
              <p className="mt-4 rounded-xl bg-amber-50 p-3 text-[13px] text-amber-800">
                {t("Не удалось загрузить. Проверь, что SQL teens-feedback.sql выполнен.", "Konnte nicht geladen werden. Wurde teens-feedback.sql ausgeführt?")}
              </p>
            )}

            {!failed && shown.length === 0 && (
              <p className="py-10 text-center text-[14px] text-neutral-400">{t("Здесь пока пусто", "Hier ist noch nichts")}</p>
            )}

            <div className="mt-4 space-y-3">
              {shown.map((row) => {
                const Icon = KIND_ICON[row.kind];
                return (
                  <div key={row.id} className="rounded-2xl bg-neutral-50 p-4">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-white px-2.5 py-1 text-[11px] font-bold ring-1 ring-neutral-200">
                        <Icon size={12} />
                        {kindLabel(row.kind)}
                      </span>
                      <span className="text-[11px] text-neutral-400">{date(row.created_at)}</span>
                    </div>

                    <p className="mt-2 text-[14px] font-bold">
                      {row.first_name} {row.last_name}
                    </p>
                    <p className="mt-1 whitespace-pre-wrap text-[14px] leading-[1.5] text-neutral-700">{row.message}</p>

                    {row.reply && (
                      <div className="mt-3 rounded-xl bg-white p-3 ring-1 ring-emerald-200">
                        <p className="text-[11px] font-bold uppercase tracking-wide text-emerald-700">{t("Твой ответ", "Eure Antwort")}</p>
                        <p className="mt-1 whitespace-pre-wrap text-[14px] leading-[1.5]">{row.reply}</p>
                      </div>
                    )}

                    <div className="mt-3">
                      <textarea
                        value={drafts[row.id] ?? ""}
                        onChange={(e) => setDrafts((d) => ({ ...d, [row.id]: e.target.value.slice(0, 1500) }))}
                        rows={2}
                        placeholder={row.reply ? t("Написать ещё ответ…", "Noch eine Antwort …") : t("Ответить подростку…", "Dem Teen antworten …")}
                        className="w-full resize-none rounded-xl border border-neutral-200 bg-white p-3 text-[14px] outline-none focus:border-neutral-900"
                      />
                      <button
                        type="button"
                        disabled={sendingId === row.id || !(drafts[row.id] ?? "").trim()}
                        onClick={() => sendReply(row)}
                        className="mt-2 flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-[#FFC93C] text-[13px] font-bold text-[#1B2431] disabled:opacity-40"
                      >
                        {sendingId === row.id ? <Loader2 size={15} className="animate-spin" /> : <Send size={14} />}
                        {t("Ответить", "Antworten")}
                      </button>
                    </div>

                    <div className="mt-3 flex gap-2">
                      {row.status === "new" ? (
                        <button
                          type="button"
                          onClick={() => setStatus(row, "done")}
                          className="flex h-9 flex-1 items-center justify-center gap-1.5 rounded-xl bg-neutral-950 text-[12px] font-semibold text-white"
                        >
                          <Check size={14} />
                          {t("Готово", "Erledigt")}
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setStatus(row, "new")}
                          className="flex h-9 flex-1 items-center justify-center gap-1.5 rounded-xl bg-white text-[12px] font-semibold ring-1 ring-neutral-200"
                        >
                          <RotateCcw size={13} />
                          {t("Вернуть в новые", "Zurück zu neu")}
                        </button>
                      )}
                      <button
                        type="button"
                        aria-label={t("Удалить", "Löschen")}
                        onClick={() => remove(row)}
                        className="flex h-9 w-9 items-center justify-center rounded-xl bg-white text-neutral-400 ring-1 ring-neutral-200"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </>
  );
}