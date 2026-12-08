"use client";

import { Check, ChevronDown, Loader2, X } from "lucide-react";
import { useState } from "react";

import type { Lang } from "@/lib/teensProgress";

export type PastLesson = {
  id: number;
  date: string;
  attended: boolean;
  self: boolean;
  absence: string | null;
};

const TX = {
  de: {
    title: "Verpasste Unterrichte erklären",
    hint: "Du warst verhindert? Schreib den Grund. Ein Leiter prüft ihn und kann deine Serie wiederherstellen.",
    was: "Ich war da",
    reason: "Grund schreiben",
    reasonEdit: "Ändern",
    undo: "Rückgängig",
    mine: "von dir markiert",
    confirmed: "bestätigt",
    excused: "Grund akzeptiert",
    pending: "Grund wird geprüft",
    declined: "Grund nicht gezählt",
    none: "Keine Unterrichte in den letzten 8 Wochen.",
    absTitle: "Warum kannst du nicht kommen?",
    absPast: "Was war der Grund?",
    absHint: "Ein Leiter prüft den Grund. Ist er gültig, bleibt deine Serie erhalten.",
    placeholder: "Zum Beispiel: krank, Familienfeier, Prüfung...",
    send: "Absenden",
    justCancel: "Nur absagen, ohne Grund",
    close: "Schließen",
    error: "Das hat nicht geklappt. Versuch es noch einmal.",
  },
  ru: {
    title: "Пропущенные уроки",
    hint: "Не смог(ла) прийти? Напиши причину. Служитель посмотрит её и может сохранить или восстановить серию.",
    was: "Я был(а)",
    reason: "Написать причину",
    reasonEdit: "Изменить",
    undo: "Отменить",
    mine: "отметил(а) сам(а)",
    confirmed: "подтверждено",
    excused: "причина принята",
    pending: "причину проверяют",
    declined: "причина не засчитана",
    none: "За последние 8 недель уроков нет.",
    absTitle: "Почему не сможешь прийти?",
    absPast: "Какая была причина?",
    absHint: "Служитель посмотрит причину. Если она уважительная, серия сохранится.",
    placeholder: "Например: болезнь, семейный праздник, экзамен...",
    send: "Отправить",
    justCancel: "Просто отменить, без причины",
    close: "Закрыть",
    error: "Не получилось. Попробуй ещё раз.",
  },
} as const;

async function post(url: string, body: unknown) {
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    return res.ok;
  } catch {
    return false;
  }
}

/* окно «почему не смогу / почему не был» */
export function AbsenceDialog({
  lang,
  entryId,
  past,
  onClose,
  onDone,
  onJustCancel,
}: {
  lang: Lang;
  entryId: number;
  past?: boolean;
  onClose: () => void;
  onDone: () => void;
  onJustCancel?: () => void;
}) {
  const t = TX[lang];
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  async function send() {
    setBusy(true);
    setFailed(false);
    const ok = await post("/api/t/absence", { entry_id: entryId, reason });
    setBusy(false);

    if (!ok) return setFailed(true);

    onDone();
    onClose();
  }

  return (
    <div className="fixed inset-0 z-[70] flex items-end justify-center bg-[#1b2431]/50" onClick={onClose}>
      <div
        className="w-full max-w-lg rounded-t-[26px] bg-[#faf8f3] p-5 pb-8 text-[#1b2431]"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="mb-3 flex items-center justify-between gap-3">
          <h2 className="text-[18px] font-extrabold">{past ? t.absPast : t.absTitle}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.close}
            className="flex h-9 w-9 items-center justify-center rounded-full bg-white ring-1 ring-[#ece6d3]"
          >
            <X size={18} />
          </button>
        </div>

        <textarea
          rows={3}
          value={reason}
          onChange={(event) => setReason(event.target.value)}
          placeholder={t.placeholder}
          className="w-full rounded-[14px] border border-[#e2dcc8] bg-white px-3 py-2.5 text-[15px] outline-none focus:border-[#1b2431]"
        />
        <p className="mt-2 text-[12px] leading-5 text-[#8a8678]">{t.absHint}</p>

        {failed && <p className="mt-2 text-[12px] font-semibold text-red-600">{t.error}</p>}

        <button
          type="button"
          disabled={busy || !reason.trim()}
          onClick={send}
          className="mt-4 flex h-12 w-full items-center justify-center rounded-[14px] bg-[#1b2431] text-[15px] font-bold text-[#ffc93c] disabled:opacity-40"
        >
          {busy ? <Loader2 size={18} className="animate-spin" /> : t.send}
        </button>

        {onJustCancel && (
          <button
            type="button"
            onClick={() => {
              onJustCancel();
              onClose();
            }}
            className="mt-2 h-11 w-full text-[13px] font-semibold text-[#8a8678] underline"
          >
            {t.justCancel}
          </button>
        )}
      </div>
    </div>
  );
}

/* «Исправить серию»: самому отметить прошедший урок или написать причину */
export function StreakFix({
  lang,
  past,
  onChanged,
}: {
  lang: Lang;
  past: PastLesson[];
  onChanged: () => void;
}) {
  const t = TX[lang];
  const [open, setOpen] = useState(false);
  const [reasonFor, setReasonFor] = useState<number | null>(null);

  const locale = lang === "ru" ? "ru-RU" : "de-DE";
  const dateLabel = (d: string) =>
    new Date(`${d}T12:00:00`).toLocaleDateString(locale, { weekday: "short", day: "numeric", month: "long" });

  const absenceText = (status: string | null) =>
    status === "excused" ? t.excused : status === "pending" ? t.pending : status === "declined" ? t.declined : null;

  return (
    <div className="mt-4 overflow-hidden rounded-[22px] border border-[#e9e3d3] bg-white">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center justify-between gap-3 px-4 py-3.5 text-left"
      >
        <span className="text-[14px] font-bold">{t.title}</span>
        <ChevronDown size={16} className={`text-[#9a9585] transition-transform ${open ? "rotate-180" : ""}`} />
      </button>

      {open && (
        <div className="border-t border-[#f0ebdc] px-4 pb-4 pt-3">
          <p className="mb-3 text-[12px] leading-5 text-[#8a8678]">{t.hint}</p>

          {past.length === 0 ? (
            <p className="py-3 text-center text-[13px] text-[#8a8678]">{t.none}</p>
          ) : (
            <ul className="divide-y divide-[#f0ebdc]">
              {past.map((lesson) => {
                const abs = absenceText(lesson.absence);

                return (
                  <li key={lesson.id} className="flex items-center gap-2 py-2.5">
                    <div className="min-w-0 flex-1">
                      <p className="text-[14px] font-semibold capitalize">{dateLabel(lesson.date)}</p>
                      <p className="text-[11px] text-[#9a9585]">
                        {lesson.attended ? t.confirmed : (abs ?? "")}
                      </p>
                    </div>

                    {lesson.attended ? (
                      <Check size={18} className="text-emerald-600" />
                    ) : (
                      lesson.absence !== "excused" && (
                        <button
                          type="button"
                          onClick={() => setReasonFor(lesson.id)}
                          className="h-9 rounded-full bg-[#ffc93c] px-3.5 text-[12px] font-extrabold text-[#1b2431]"
                        >
                          {lesson.absence ? t.reasonEdit : t.reason}
                        </button>
                      )
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}

      {reasonFor != null && (
        <AbsenceDialog
          lang={lang}
          entryId={reasonFor}
          past
          onClose={() => setReasonFor(null)}
          onDone={onChanged}
        />
      )}
    </div>
  );
}