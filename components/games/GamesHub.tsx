"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { Eye, EyeOff, Gamepad2, Loader2, Moon, Paintbrush, Pencil, Plus, Trash2 } from "lucide-react";

import { useLanguage } from "@/components/LanguageProvider";
import QuizEditor from "@/components/games/QuizEditor";
import { bcCall } from "@/lib/bcAdminClient";

type Settings = { all: boolean; quiz: boolean; mafia: boolean; draw: boolean };
type QuizItem = { id: number; title: string; topic: string | null; count: number; by: string | null; mine: boolean };

const card = "rounded-[22px] border border-[#ece6d3] bg-white p-4";

function Toggle({ on, onChange, disabled }: { on: boolean; onChange: (v: boolean) => void; disabled?: boolean }) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={() => onChange(!on)}
      className={"relative h-7 w-12 shrink-0 rounded-full transition-colors duration-500 disabled:opacity-50 " + (on ? "bg-[#1b2431]" : "bg-[#ddd7c4]")}
    >
      <span className="absolute top-0.5 h-6 w-6 rounded-full bg-white transition-all duration-500" style={{ left: on ? 22 : 2 }} />
    </button>
  );
}

export default function GamesHub() {
  const router = useRouter();
  const { language } = useLanguage();
  const isRu = language === "ru";
  const t = (ru: string, de: string) => (isRu ? ru : de);

  const [settings, setSettings] = useState<Settings | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [drawLang, setDrawLang] = useState<"ru" | "de">(isRu ? "ru" : "de");
  const [drawTime, setDrawTime] = useState(90);
  const [drawCycles, setDrawCycles] = useState(1);
  const [drawWords, setDrawWords] = useState("");
  const [quizzes, setQuizzes] = useState<QuizItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [editor, setEditor] = useState<{ id: number | null } | null>(null);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState("");

  const [quizId, setQuizId] = useState<number | null>(null);
  const [mode, setMode] = useState<"solo" | "team">("solo");
  const [teams, setTeams] = useState(2);
  const [prophet, setProphet] = useState(true);
  const [healer, setHealer] = useState(true);
  const [dayTime, setDayTime] = useState(120);
  const [manual, setManual] = useState(true);

  const load = useCallback(async () => {
    const [s, q] = await Promise.all([
      bcCall<{ settings?: Settings; isAdmin?: boolean }>("GET", "/api/games/settings"),
      bcCall<{ quizzes?: QuizItem[] }>("GET", "/api/games/quizzes"),
    ]);
    if (s.data.settings) setSettings(s.data.settings);
    setIsAdmin(!!s.data.isAdmin);
    setQuizzes(q.data.quizzes ?? []);
    setLoading(false);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function toggle(key: keyof Settings, enabled: boolean) {
    const r = await bcCall<{ settings?: Settings }>("POST", "/api/games/settings", { key, enabled });
    if (r.data.settings) setSettings(r.data.settings);
  }

  async function create(type: "quiz" | "mafia" | "draw") {
    setError("");
    setCreating(true);
    const body =
      type === "quiz"
        ? { action: "create", type, quiz_set_id: quizId, mode, teams }
        : type === "draw"
          ? { action: "create", type, lang: drawLang, time: drawTime, cycles: drawCycles, words: drawWords }
          : { action: "create", type, prophet, healer, dayTime, manual };
    const r = await bcCall<{ code?: string; error?: string }>("POST", "/api/games/host", body);
    setCreating(false);
    if (r.data.code) router.push(`/games/host/${r.data.code}`);
    else setError(r.data.error === "noquiz" ? t("Сначала выбери квиз", "Bitte zuerst ein Quiz wählen") : t("Не удалось создать игру", "Spiel konnte nicht erstellt werden"));
  }

  async function removeQuiz(q: QuizItem) {
    if (!window.confirm(t(`Удалить квиз «${q.title}»?`, `Quiz „${q.title}“ löschen?`))) return;
    await bcCall("POST", "/api/games/quizzes", { action: "delete", id: q.id });
    void load();
  }

  if (loading) {
    return <div className="flex justify-center py-16"><Loader2 className="animate-spin" /></div>;
  }

  const readOnly = !isAdmin;

  return (
    <div className="text-[#1b2431]">
      <div className="mt-5">
        <p className="text-[14px] text-[#6f6a5c]">
          {t("Запусти игру на уроке: подростки заходят с телефонов, а ты показываешь экран на бимере.", "Starte ein Spiel im Unterricht: Teens spielen am Handy, du zeigst den Bildschirm am Beamer.")}
        </p>

        {error && <p className="mt-3 rounded-xl bg-red-50 px-3 py-2 text-[13px] font-semibold text-red-700">{error}</p>}

        {/* ---- доступ ---- */}
        {settings && (
          <section className={card + " mt-5"}>
            <h2 className="flex items-center gap-2 text-[15px] font-extrabold">
              {settings.all ? <Eye size={16} className="text-[#9a6b00]" /> : <EyeOff size={16} className="text-[#9a6b00]" />}
              {t("Доступ для подростков", "Zugriff für Teens")}
            </h2>
            <div className="mt-3 space-y-3">
              {([
                ["all", t("Игры включены", "Spiele aktiv"), t("Если выключить, вкладка «Игры» у подростков будет пустой", "Wenn aus, ist der Tab „Spiele“ leer")],
                ["quiz", t("Квиз", "Quiz"), ""],
                ["mafia", t("Мафия", "Mafia"), ""],
                ["draw", t("Рисуй и угадывай", "Malen und Raten"), ""],
              ] as [keyof Settings, string, string][]).map(([k, name, hint]) => (
                <div key={k} className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-[14px] font-semibold">{name}</p>
                    {hint && <p className="text-[12px] text-[#8a8678]">{hint}</p>}
                  </div>
                  <Toggle on={settings[k]} disabled={readOnly || (k !== "all" && !settings.all)} onChange={(v) => toggle(k, v)} />
                </div>
              ))}
            </div>
            {readOnly && <p className="mt-3 text-[12px] text-[#8a8678]">{t("Включать и выключать игры может только админ.", "Nur Admins können Spiele ein- und ausschalten.")}</p>}
            <p className="mt-3 text-[12px] text-[#8a8678]">{t("Подростки видят игру, только пока ты держишь комнату открытой.", "Teens sehen ein Spiel nur, solange der Raum offen ist.")}</p>
          </section>
        )}

        {/* ---- квиз ---- */}
        <section className={card + " mt-4"}>
          <h2 className="flex items-center gap-2 text-[15px] font-extrabold"><Gamepad2 size={16} className="text-[#9a6b00]" />{t("Квиз", "Quiz")}</h2>
          <p className="mt-1 text-[13px] text-[#6f6a5c]">{t("Вопросы с вариантами ответа, таймер, очки за скорость и подиум.", "Fragen mit Antworten, Timer, Punkte für Tempo und Siegerpodest.")}</p>

          {quizzes.length === 0 ? (
            <p className="mt-3 rounded-xl bg-[#faf8f3] p-3 text-[13px] text-[#6f6a5c]">{t("Квизов пока нет. Создай первый ниже.", "Noch keine Quiz. Erstelle unten das erste.")}</p>
          ) : (
            <div className="mt-3 space-y-2">
              {quizzes.map((q) => (
                <div key={q.id} className={"flex items-center gap-2 rounded-2xl p-3 ring-2 transition-colors duration-500 " + (quizId === q.id ? "bg-[#fff4d1] ring-[#ffc93c]" : "bg-[#faf8f3] ring-transparent")}>
                  <button type="button" onClick={() => setQuizId(q.id)} className="min-w-0 flex-1 text-left">
                    <p className="truncate text-[15px] font-bold">{q.title}</p>
                    <p className="truncate text-[12px] text-[#8a8678]">
                      {q.count} {t("вопр.", "Fr.")}{q.topic ? ` · ${q.topic}` : ""}{q.by ? ` · ${q.by}` : ""}
                    </p>
                  </button>
                  {q.mine && (
                    <>
                      <button type="button" onClick={() => setEditor({ id: q.id })} aria-label="edit" className="flex h-9 w-9 items-center justify-center rounded-full bg-white ring-1 ring-[#e2dcc8]"><Pencil size={15} /></button>
                      <button type="button" onClick={() => removeQuiz(q)} aria-label="delete" className="flex h-9 w-9 items-center justify-center rounded-full bg-white text-red-600 ring-1 ring-[#e2dcc8]"><Trash2 size={15} /></button>
                    </>
                  )}
                </div>
              ))}
            </div>
          )}

          <button type="button" onClick={() => setEditor({ id: null })} className="mt-3 flex h-11 w-full items-center justify-center gap-2 rounded-full bg-white text-[14px] font-semibold ring-1 ring-[#e2dcc8]">
            <Plus size={16} />
            {t("Новый квиз", "Neues Quiz")}
          </button>

          <div className="mt-4 grid grid-cols-2 gap-2">
            {(["solo", "team"] as const).map((m) => (
              <button key={m} type="button" onClick={() => setMode(m)} className={"h-11 rounded-full text-[14px] font-bold transition-colors duration-500 " + (mode === m ? "bg-[#1b2431] text-[#ffc93c]" : "bg-[#f3efe2] text-[#5b5a50]")}>
                {m === "solo" ? t("Каждый сам за себя", "Jeder für sich") : t("Командами", "In Teams")}
              </button>
            ))}
          </div>
          {mode === "team" && (
            <label className="mt-3 flex items-center gap-2 text-[13px] font-semibold text-[#5b5a50]">
              {t("Команд", "Teams")}
              <select value={teams} onChange={(e) => setTeams(Number(e.target.value))} className="rounded-lg border border-[#e2dcc8] bg-white px-2 py-1.5">
                {[2, 3, 4].map((n) => <option key={n} value={n}>{n}</option>)}
              </select>
            </label>
          )}
          <button type="button" disabled={creating || !quizId || (settings ? !settings.quiz : false)} onClick={() => create("quiz")} className="mt-4 flex h-12 w-full items-center justify-center gap-2 rounded-full bg-[#ffc93c] text-[15px] font-extrabold disabled:opacity-40">
            {creating && <Loader2 size={16} className="animate-spin" />}
            {t("Открыть комнату", "Raum öffnen")}
          </button>
          {settings && !settings.quiz && <p className="mt-2 text-[12px] text-[#8a8678]">{t("Квиз выключен в настройках доступа.", "Quiz ist ausgeschaltet.")}</p>}
        </section>

        {/* ---- мафия ---- */}
        <section className={card + " mt-4"}>
          <h2 className="flex items-center gap-2 text-[15px] font-extrabold"><Moon size={16} className="text-[#9a6b00]" />{t("Мафия", "Mafia")}</h2>
          <p className="mt-1 text-[13px] text-[#6f6a5c]">
            {t("Предатели, ученики, пророк и целитель. От 5 игроков. Роли раздаются на телефоны.", "Verräter, Jünger, Prophet und Heiler. Ab 5 Spielern. Rollen kommen aufs Handy.")}
          </p>
          <div className="mt-3 space-y-3">
            <div className="flex items-center justify-between gap-3">
              <span className="text-[14px] font-semibold">{t("Пророк (проверяет игрока)", "Prophet (prüft einen Spieler)")}</span>
              <Toggle on={prophet} onChange={setProphet} />
            </div>
            <div className="flex items-center justify-between gap-3">
              <span className="text-[14px] font-semibold">{t("Целитель (спасает игрока)", "Heiler (rettet einen Spieler)")}</span>
              <Toggle on={healer} onChange={setHealer} />
            </div>
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <span className="text-[14px] font-semibold">{t("Веду сам, без таймеров", "Ich leite selbst, ohne Timer")}</span>
                <p className="text-[12px] text-[#8a8678]">{t("Ночь, день и голосование переключаешь ты кнопкой с телефона. Ноутбук не нужен.", "Nacht, Tag und Abstimmung schaltest du per Knopf am Handy. Kein Laptop nötig.")}</p>
              </div>
              <Toggle on={manual} onChange={setManual} />
            </div>
            {!manual && <label className="flex items-center justify-between gap-3 text-[14px] font-semibold">
              {t("Обсуждение днём", "Diskussion am Tag")}
              <select value={dayTime} onChange={(e) => setDayTime(Number(e.target.value))} className="rounded-lg border border-[#e2dcc8] bg-white px-2 py-1.5">
                {[60, 120, 180, 300].map((s) => <option key={s} value={s}>{s / 60} {t("мин", "Min.")}</option>)}
              </select>
            </label>}
          </div>
          <button type="button" disabled={creating || (settings ? !settings.mafia : false)} onClick={() => create("mafia")} className="mt-4 flex h-12 w-full items-center justify-center gap-2 rounded-full bg-[#ffc93c] text-[15px] font-extrabold disabled:opacity-40">
            {creating && <Loader2 size={16} className="animate-spin" />}
            {t("Открыть комнату", "Raum öffnen")}
          </button>
        </section>

        {/* ---- рисуй и угадывай ---- */}
        <section className={card + " mt-4"}>
          <h2 className="flex items-center gap-2 text-[15px] font-extrabold"><Paintbrush size={16} className="text-[#9a6b00]" />{t("Рисуй и угадывай", "Malen und Raten")}</h2>
          <p className="mt-1 text-[13px] text-[#6f6a5c]">
            {t("Один рисует слово на телефоне, остальные угадывают. Слова из Библии выбираются сами. От 2 игроков.", "Einer malt ein Wort am Handy, die anderen raten. Bibel-Wörter werden automatisch gewählt. Ab 2 Spielern.")}
          </p>
          <div className="mt-3 space-y-3">
            <label className="flex items-center justify-between gap-3 text-[14px] font-semibold">
              {t("Язык слов", "Sprache der Wörter")}
              <select value={drawLang} onChange={(e) => setDrawLang(e.target.value === "de" ? "de" : "ru")} className="rounded-lg border border-[#e2dcc8] bg-white px-2 py-1.5">
                <option value="ru">Русский</option>
                <option value="de">Deutsch</option>
              </select>
            </label>
            <label className="flex items-center justify-between gap-3 text-[14px] font-semibold">
              {t("Время на рисунок", "Zeit pro Bild")}
              <select value={drawTime} onChange={(e) => setDrawTime(Number(e.target.value))} className="rounded-lg border border-[#e2dcc8] bg-white px-2 py-1.5">
                {[60, 90, 120].map((s) => <option key={s} value={s}>{s} {t("сек", "Sek.")}</option>)}
              </select>
            </label>
            <label className="flex items-center justify-between gap-3 text-[14px] font-semibold">
              {t("Кругов (каждый рисует раз за круг)", "Runden (jeder malt einmal pro Runde)")}
              <select value={drawCycles} onChange={(e) => setDrawCycles(Number(e.target.value))} className="rounded-lg border border-[#e2dcc8] bg-white px-2 py-1.5">
                {[1, 2, 3].map((n) => <option key={n} value={n}>{n}</option>)}
              </select>
            </label>
            <label className="block text-[14px] font-semibold">
              {t("Свои слова (по одному в строке, можно не заполнять)", "Eigene Wörter (eins pro Zeile, optional)")}
              <textarea value={drawWords} onChange={(e) => setDrawWords(e.target.value)} rows={3} className="mt-1.5 w-full rounded-xl border border-[#e2dcc8] bg-white px-3 py-2 text-[14px] font-normal" />
            </label>
          </div>
          <button type="button" disabled={creating || (settings ? !settings.draw : false)} onClick={() => create("draw")} className="mt-4 flex h-12 w-full items-center justify-center gap-2 rounded-full bg-[#ffc93c] text-[15px] font-extrabold disabled:opacity-40">
            {creating && <Loader2 size={16} className="animate-spin" />}
            {t("Открыть комнату", "Raum öffnen")}
          </button>
        </section>
      </div>

      {editor && (
        <QuizEditor
          id={editor.id}
          isRu={isRu}
          onClose={() => setEditor(null)}
          onSaved={() => {
            setEditor(null);
            void load();
          }}
        />
      )}
    </div>
  );
}