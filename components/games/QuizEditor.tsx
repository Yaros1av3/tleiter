"use client";

import { useEffect, useState } from "react";
import { ArrowDown, ArrowUp, Loader2, Plus, Trash2, X } from "lucide-react";

import { bcCall } from "@/lib/bcAdminClient";

type Q = { q: string; options: string[]; correct: number; time: number };
const blank = (): Q => ({ q: "", options: ["", "", "", ""], correct: 0, time: 20 });
const TIMES = [10, 15, 20, 30, 45, 60, 90, 120];
const inputCls = "w-full rounded-xl border border-[#e2dcc8] bg-white px-3.5 py-2.5 text-[15px] outline-none focus:border-[#1b2431]";

export default function QuizEditor({ id, isRu, onClose, onSaved }: { id: number | null; isRu: boolean; onClose: () => void; onSaved: () => void }) {
  const t = (ru: string, de: string) => (isRu ? ru : de);
  const [title, setTitle] = useState("");
  const [topic, setTopic] = useState("");
  const [qs, setQs] = useState<Q[]>([blank()]);
  const [loading, setLoading] = useState(!!id);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!id) return;
    void (async () => {
      const r = await bcCall<{ quiz?: { title: string; topic: string | null; questions: Q[] } }>("GET", `/api/games/quizzes?id=${id}`);
      const q = r.data.quiz;
      if (q) {
        setTitle(q.title);
        setTopic(q.topic ?? "");
        setQs(q.questions.map((x) => ({ ...x, options: [...x.options, "", "", "", ""].slice(0, 4) })));
      }
      setLoading(false);
    })();
  }, [id]);

  function patch(i: number, p: Partial<Q>) {
    setQs((all) => all.map((q, k) => (k === i ? { ...q, ...p } : q)));
  }
  function move(i: number, d: number) {
    setQs((all) => {
      const j = i + d;
      if (j < 0 || j >= all.length) return all;
      const c = [...all];
      [c[i], c[j]] = [c[j], c[i]];
      return c;
    });
  }

  async function save() {
    setError("");
    if (!title.trim()) return setError(t("Напиши название квиза", "Titel eingeben"));
    for (let i = 0; i < qs.length; i++) {
      const q = qs[i];
      const filled = q.options.filter((o) => o.trim()).length;
      if (!q.q.trim()) return setError(t(`Вопрос ${i + 1}: напиши текст вопроса`, `Frage ${i + 1}: Text fehlt`));
      if (filled < 2) return setError(t(`Вопрос ${i + 1}: нужно минимум 2 варианта`, `Frage ${i + 1}: mindestens 2 Antworten`));
      if (!q.options[q.correct]?.trim()) return setError(t(`Вопрос ${i + 1}: отметь правильный ответ среди заполненных`, `Frage ${i + 1}: richtige Antwort markieren`));
    }
    setSaving(true);
    const r = await bcCall("POST", "/api/games/quizzes", { action: "save", id, title, topic, questions: qs });
    setSaving(false);
    if (!r.ok) return setError(t("Не удалось сохранить", "Speichern fehlgeschlagen"));
    onSaved();
  }

  return (
    <div className="fixed inset-0 z-[80] flex items-end justify-center bg-[#1b2431]/40 sm:items-center" onClick={onClose}>
      <div className="max-h-[94vh] w-full max-w-xl overflow-y-auto rounded-t-[26px] bg-[#faf8f3] p-5 pb-8 sm:rounded-[26px]" onClick={(e) => e.stopPropagation()}>
        <div className="mb-4 flex items-center justify-between gap-3">
          <h2 className="text-[18px] font-extrabold">{id ? t("Изменить квиз", "Quiz ändern") : t("Новый квиз", "Neues Quiz")}</h2>
          <button type="button" onClick={onClose} aria-label="Close" className="flex h-9 w-9 items-center justify-center rounded-full bg-white ring-1 ring-[#ece6d3]"><X size={18} /></button>
        </div>

        {loading ? (
          <div className="flex justify-center py-10"><Loader2 className="animate-spin" /></div>
        ) : (
          <div className="space-y-3">
            <input className={inputCls} placeholder={t("Название (например: Урок 14 декабря)", "Titel")} value={title} onChange={(e) => setTitle(e.target.value)} maxLength={80} />
            <input className={inputCls} placeholder={t("Тема урока (необязательно)", "Thema (optional)")} value={topic} onChange={(e) => setTopic(e.target.value)} maxLength={80} />

            {qs.map((q, i) => (
              <div key={i} className="rounded-[18px] border border-[#ece6d3] bg-white p-3.5">
                <div className="mb-2 flex items-center justify-between">
                  <span className="text-[13px] font-bold text-[#9a6b00]">{t("Вопрос", "Frage")} {i + 1}</span>
                  <span className="flex items-center gap-1">
                    <button type="button" onClick={() => move(i, -1)} aria-label="up" className="flex h-8 w-8 items-center justify-center rounded-full bg-[#f3efe2]"><ArrowUp size={14} /></button>
                    <button type="button" onClick={() => move(i, 1)} aria-label="down" className="flex h-8 w-8 items-center justify-center rounded-full bg-[#f3efe2]"><ArrowDown size={14} /></button>
                    <button type="button" onClick={() => setQs((a) => (a.length > 1 ? a.filter((_, k) => k !== i) : a))} aria-label="delete" className="flex h-8 w-8 items-center justify-center rounded-full bg-red-50 text-red-600"><Trash2 size={14} /></button>
                  </span>
                </div>
                <textarea rows={2} className={inputCls} placeholder={t("Текст вопроса", "Fragetext")} value={q.q} onChange={(e) => patch(i, { q: e.target.value })} maxLength={240} />
                <div className="mt-2 space-y-2">
                  {q.options.map((o, k) => (
                    <label key={k} className="flex items-center gap-2.5">
                      <input type="radio" name={`c${i}`} checked={q.correct === k} onChange={() => patch(i, { correct: k })} className="h-5 w-5 accent-[#1b2431]" />
                      <input
                        className={inputCls}
                        placeholder={`${t("Вариант", "Antwort")} ${"ABCD"[k]}${k >= 2 ? t(" (необязательно)", " (optional)") : ""}`}
                        value={o}
                        maxLength={120}
                        onChange={(e) => patch(i, { options: q.options.map((x, n) => (n === k ? e.target.value : x)) })}
                      />
                    </label>
                  ))}
                </div>
                <p className="mt-1 text-[12px] text-[#8a8678]">{t("Кружок слева отмечает правильный ответ.", "Der Kreis links markiert die richtige Antwort.")}</p>
                <label className="mt-2 flex items-center gap-2 text-[13px] font-semibold text-[#5b5a50]">
                  {t("Время на ответ", "Zeit")}
                  <select value={q.time} onChange={(e) => patch(i, { time: Number(e.target.value) })} className="rounded-lg border border-[#e2dcc8] bg-white px-2 py-1.5">
                    {TIMES.map((s) => <option key={s} value={s}>{s} {t("сек", "Sek.")}</option>)}
                  </select>
                </label>
              </div>
            ))}

            <button type="button" onClick={() => setQs((a) => [...a, blank()])} disabled={qs.length >= 40} className="flex h-11 w-full items-center justify-center gap-2 rounded-full bg-white text-[14px] font-semibold ring-1 ring-[#e2dcc8]">
              <Plus size={16} />
              {t("Добавить вопрос", "Frage hinzufügen")}
            </button>

            {error && <p className="rounded-xl bg-red-50 px-3 py-2 text-[13px] font-semibold text-red-700">{error}</p>}
            <button type="button" onClick={save} disabled={saving} className="flex h-12 w-full items-center justify-center gap-2 rounded-full bg-[#1b2431] text-[15px] font-bold text-[#ffc93c] disabled:opacity-50">
              {saving && <Loader2 size={16} className="animate-spin" />}
              {t("Сохранить квиз", "Quiz speichern")}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}