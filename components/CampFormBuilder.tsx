"use client";

import { useState, type ReactNode } from "react";
import { ArrowDown, ArrowUp, Check, EyeOff, Loader2, Plus, RotateCcw, Trash2, X } from "lucide-react";

import {
  DEFAULT_FORM,
  FIELD_TYPES,
  FIXED_OPTION_KEYS,
  LOCKED_KEYS,
  SECTIONS,
  newFieldKey,
  type FieldOption,
  type FieldType,
  type FormField,
  type SectionId,
} from "@/lib/campReg";

const inputCls =
  "w-full rounded-[12px] border border-[#e2dcc8] bg-white px-3 py-2.5 text-[14px] outline-none focus:border-[#1b2431]";

function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  return (
    <div className="fixed inset-0 z-[80] flex items-end justify-center bg-[#1b2431]/40 sm:items-center" onClick={onClose}>
      <div
        className="max-h-[94vh] w-full max-w-lg overflow-y-auto rounded-t-[26px] bg-[#faf8f3] p-5 pb-8 sm:rounded-[26px]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between gap-3">
          <h2 className="text-[18px] font-extrabold tracking-[-0.01em]">{title}</h2>
          <button type="button" onClick={onClose} aria-label="Close" className="flex h-9 w-9 items-center justify-center rounded-full bg-white ring-1 ring-[#ece6d3]">
            <X size={18} />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: string }) {
  return (
    <label className="block">
      <span className="mb-1 block text-[10px] font-bold uppercase tracking-[0.14em] text-[#9a9585]">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-[12px] leading-snug text-[#8a8678]">{hint}</span>}
    </label>
  );
}

function Switch({ on, onChange, label, disabled }: { on: boolean; onChange: (v: boolean) => void; label: string; disabled?: boolean }) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={() => onChange(!on)}
      className={"flex w-full items-center justify-between gap-3 rounded-[14px] bg-white px-4 py-3 text-left ring-1 ring-[#ece6d3] " + (disabled ? "opacity-50" : "")}
    >
      <span className="text-[14px] font-semibold">{label}</span>
      <span className={"relative h-6 w-11 shrink-0 rounded-full transition " + (on ? "bg-[#1b2431]" : "bg-[#d6d2c3]")}>
        <span className={"absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all " + (on ? "left-[22px]" : "left-0.5")} />
      </span>
    </button>
  );
}

const optionsToText = (options?: FieldOption[]) => (options ?? []).map((o) => (o.de && o.de !== o.ru ? `${o.ru} | ${o.de}` : o.ru)).join("\n");

function textToOptions(text: string): FieldOption[] {
  const out: FieldOption[] = [];
  for (const line of text.split("\n")) {
    const [ruRaw, deRaw] = line.split("|");
    const ru = (ruRaw ?? "").trim();
    const de = (deRaw ?? "").trim();
    if (!ru && !de) continue;
    const value = ru || de;
    if (out.some((o) => o.value === value)) continue;
    out.push({ value, ru: ru || de, de: de || ru });
  }
  return out;
}

export default function CampFormBuilder({
  initial,
  isRu,
  onSave,
  onClose,
}: {
  initial: FormField[];
  isRu: boolean;
  onSave: (form: FormField[]) => Promise<boolean>;
  onClose: () => void;
}) {
  const t = (ru: string, de: string) => (isRu ? ru : de);

  const [form, setForm] = useState<FormField[]>(initial);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [edit, setEdit] = useState<{ field: FormField; isNew: boolean; optionsText: string; help_ru: string; help_de: string } | null>(null);
  const [problem, setProblem] = useState("");

  const labelOf = (f: FormField) => (isRu ? f.label.ru : f.label.de);
  const typeName = (type: FieldType) => {
    const x = FIELD_TYPES.find((y) => y.id === type);
    return x ? (isRu ? x.ru : x.de) : type;
  };

  function change(next: FormField[]) {
    setForm(next);
    setDirty(true);
  }

  function move(key: string, dir: -1 | 1) {
    const index = form.findIndex((f) => f.key === key);
    const section = form[index].section;
    let j = index + dir;
    while (j >= 0 && j < form.length && form[j].section !== section) j += dir;
    if (j < 0 || j >= form.length) return;
    const next = [...form];
    [next[index], next[j]] = [next[j], next[index]];
    change(next);
  }

  function startEdit(field: FormField, isNew = false) {
    setProblem("");
    setEdit({
      field: { ...field, label: { ...field.label }, options: field.options ? field.options.map((o) => ({ ...o })) : undefined },
      isNew,
      optionsText: optionsToText(field.options),
      help_ru: field.help?.ru ?? "",
      help_de: field.help?.de ?? "",
    });
  }

  function addField(section: SectionId) {
    startEdit(
      {
        key: newFieldKey(),
        builtin: false,
        type: "text",
        section,
        label: { ru: "", de: "" },
        required: false,
        enabled: true,
      },
      true,
    );
  }

  function applyEdit() {
    if (!edit) return;
    const f = edit.field;
    const ru = f.label.ru.trim();
    const de = f.label.de.trim();
    if (!ru && !de) return setProblem(t("Напиши вопрос хотя бы на одном языке.", "Bitte die Frage in mindestens einer Sprache schreiben."));

    const next: FormField = {
      ...f,
      label: { ru: ru || de, de: de || ru },
      help: edit.help_ru.trim() || edit.help_de.trim() ? { ru: edit.help_ru.trim() || edit.help_de.trim(), de: edit.help_de.trim() || edit.help_ru.trim() } : undefined,
    };

    const hasOptions = next.type === "choice" || next.type === "multi";
    const editableOptions = hasOptions && !FIXED_OPTION_KEYS.includes(next.key);
    if (editableOptions) {
      const options = textToOptions(edit.optionsText);
      if (options.length < 2 && !next.builtin) return setProblem(t("Добавь хотя бы два варианта ответа, каждый с новой строки.", "Bitte mindestens zwei Antworten angeben, jede in einer neuen Zeile."));
      if (options.length > 0) next.options = options;
    }
    if (!hasOptions && !next.builtin) next.options = undefined;

    if (edit.isNew) change([...form, next]);
    else change(form.map((x) => (x.key === next.key ? next : x)));
    setEdit(null);
  }

  function remove(key: string) {
    if (!window.confirm(t("Удалить этот вопрос? Уже полученные ответы останутся в заявках.", "Diese Frage löschen? Bereits erhaltene Antworten bleiben in den Anmeldungen."))) return;
    change(form.filter((f) => f.key !== key));
    setEdit(null);
  }

  function reset() {
    if (!window.confirm(t("Вернуть стандартную форму? Все свои вопросы и правки будут убраны (полученные ответы останутся).", "Standardformular wiederherstellen? Eigene Fragen und Änderungen werden entfernt (erhaltene Antworten bleiben)."))) return;
    change(DEFAULT_FORM.map((f) => ({ ...f })));
  }

  async function save() {
    setSaving(true);
    const ok = await onSave(form);
    setSaving(false);
    if (ok) onClose();
    else setProblem(t("Не удалось сохранить. Попробуй ещё раз.", "Speichern fehlgeschlagen. Bitte noch einmal versuchen."));
  }

  function close() {
    if (dirty && !window.confirm(t("Закрыть без сохранения?", "Ohne Speichern schließen?"))) return;
    onClose();
  }

  return (
    <>
      <Sheet title={t("Вопросы формы", "Formularfragen")} onClose={close}>
        <p className="mb-4 text-[13px] leading-5 text-[#6f6a5c]">
          {t(
            "Нажмите на вопрос, чтобы изменить текст, сделать его обязательным или скрыть. Стрелками меняется порядок внутри раздела. Свои вопросы добавляйте кнопкой «Добавить».",
            "Tippe auf eine Frage, um Text zu ändern, sie als Pflicht zu setzen oder auszublenden. Mit den Pfeilen änderst du die Reihenfolge im Abschnitt. Eigene Fragen fügst du mit „Hinzufügen“ ein.",
          )}
        </p>

        <div className="space-y-5">
          {SECTIONS.map((section) => {
            const list = form.filter((f) => f.section === section.id);
            return (
              <section key={section.id}>
                <div className="mb-1.5 flex items-center justify-between">
                  <h3 className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#9a9585]">{isRu ? section.ru : section.de}</h3>
                  <button type="button" onClick={() => addField(section.id)} className="flex h-8 items-center gap-1 rounded-full bg-[#1b2431] px-3 text-[12px] font-bold text-[#ffc93c]">
                    <Plus size={13} />
                    {t("Добавить", "Hinzufügen")}
                  </button>
                </div>

                {list.length === 0 ? (
                  <p className="rounded-[14px] border border-dashed border-[#d9d3c1] px-4 py-3 text-[13px] text-[#8a8678]">{t("В этом разделе пока ничего нет.", "In diesem Abschnitt ist noch nichts.")}</p>
                ) : (
                  <ul className="overflow-hidden rounded-[18px] border border-[#ece6d3] bg-white">
                    {list.map((f, i) => (
                      <li key={f.key} className={"flex items-center gap-1 " + (i > 0 ? "border-t border-[#f0ebdc]" : "")}>
                        <button type="button" onClick={() => startEdit(f)} className="min-w-0 flex-1 px-4 py-3 text-left">
                          <span className={"block truncate text-[14px] font-semibold " + (f.enabled ? "" : "text-[#a8a493] line-through")}>{labelOf(f)}</span>
                          <span className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-[#8a8678]">
                            <span>{typeName(f.type)}</span>
                            {f.required && <span className="font-bold text-[#c2410c]">{t("обязательно", "Pflicht")}</span>}
                            {!f.enabled && (
                              <span className="inline-flex items-center gap-1">
                                <EyeOff size={11} />
                                {t("скрыто", "ausgeblendet")}
                              </span>
                            )}
                            {!f.builtin && <span className="rounded-full bg-[#fff4d1] px-1.5 text-[#9a6b00]">{t("свой", "eigene")}</span>}
                          </span>
                        </button>
                        <button type="button" onClick={() => move(f.key, -1)} aria-label="Up" className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[#8a8678] active:bg-black/5">
                          <ArrowUp size={16} />
                        </button>
                        <button type="button" onClick={() => move(f.key, 1)} aria-label="Down" className="mr-1 flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[#8a8678] active:bg-black/5">
                          <ArrowDown size={16} />
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            );
          })}
        </div>

        {problem && !edit && <p className="mt-4 rounded-[14px] bg-red-50 px-4 py-3 text-[13px] font-semibold text-red-700">{problem}</p>}

        <button type="button" disabled={saving || !dirty} onClick={save} className="mt-5 flex h-12 w-full items-center justify-center gap-2 rounded-[14px] bg-[#1b2431] text-[15px] font-bold text-[#ffc93c] disabled:opacity-40">
          {saving ? <Loader2 size={18} className="animate-spin" /> : t("Сохранить форму", "Formular speichern")}
        </button>

        <button type="button" onClick={reset} className="mt-3 flex h-10 w-full items-center justify-center gap-2 text-[13px] font-semibold text-[#8a8678]">
          <RotateCcw size={14} />
          {t("Вернуть стандартную форму", "Standardformular wiederherstellen")}
        </button>
      </Sheet>

      {edit && (
        <Sheet title={edit.isNew ? t("Новый вопрос", "Neue Frage") : t("Вопрос", "Frage")} onClose={() => setEdit(null)}>
          <div className="space-y-3">
            <Field label={t("Вопрос по-русски", "Frage auf Russisch")}>
              <input className={inputCls} value={edit.field.label.ru} onChange={(e) => setEdit({ ...edit, field: { ...edit.field, label: { ...edit.field.label, ru: e.target.value } } })} />
            </Field>
            <Field label={t("Вопрос по-немецки", "Frage auf Deutsch")}>
              <input className={inputCls} value={edit.field.label.de} onChange={(e) => setEdit({ ...edit, field: { ...edit.field, label: { ...edit.field.label, de: e.target.value } } })} />
            </Field>

            {edit.field.type !== "checkbox" && (
              <>
                <Field label={edit.field.type === "info" ? t("Текст блока по-русски", "Text des Blocks, Russisch") : t("Подсказка под вопросом, по-русски (необязательно)", "Hinweis unter der Frage, Russisch (optional)")}>
                  <textarea rows={edit.field.type === "info" ? 8 : 2} className={inputCls} value={edit.help_ru} onChange={(e) => setEdit({ ...edit, help_ru: e.target.value })} />
                </Field>
                <Field label={edit.field.type === "info" ? t("Текст блока по-немецки", "Text des Blocks, Deutsch") : t("Подсказка под вопросом, по-немецки (необязательно)", "Hinweis unter der Frage, Deutsch (optional)")}>
                  <textarea rows={edit.field.type === "info" ? 8 : 2} className={inputCls} value={edit.help_de} onChange={(e) => setEdit({ ...edit, help_de: e.target.value })} />
                </Field>
              </>
            )}

            {edit.field.builtin ? (
              <p className="rounded-[12px] bg-[#f1ecdc] px-3 py-2 text-[12px] text-[#5b5a50]">{t("Стандартный вопрос: тип ответа не меняется.", "Standardfrage: der Antworttyp bleibt gleich.")} {typeName(edit.field.type)}</p>
            ) : (
              <Field label={t("Тип ответа", "Antworttyp")}>
                <select
                  className={inputCls}
                  value={edit.field.type}
                  onChange={(e) => setEdit({ ...edit, field: { ...edit.field, type: e.target.value as FieldType } })}
                >
                  {FIELD_TYPES.map((x) => (
                    <option key={x.id} value={x.id}>
                      {isRu ? x.ru : x.de}
                    </option>
                  ))}
                </select>
              </Field>
            )}

            {(edit.field.type === "choice" || edit.field.type === "multi") && !FIXED_OPTION_KEYS.includes(edit.field.key) && (
              <Field
                label={t("Варианты ответа (каждый с новой строки)", "Antworten (jede in einer neuen Zeile)")}
                hint={t("Для двух языков пишите через черту: «Да | Ja». Без черты вариант будет одинаков на обоих языках.", "Für zwei Sprachen mit Strich: „Ja | Да“. Ohne Strich gilt der Text in beiden Sprachen.")}
              >
                <textarea rows={5} className={inputCls} value={edit.optionsText} onChange={(e) => setEdit({ ...edit, optionsText: e.target.value })} />
              </Field>
            )}

            <Field label={t("Раздел", "Abschnitt")}>
              <select className={inputCls} value={edit.field.section} onChange={(e) => setEdit({ ...edit, field: { ...edit.field, section: e.target.value as SectionId } })}>
                {SECTIONS.map((s) => (
                  <option key={s.id} value={s.id}>
                    {isRu ? s.ru : s.de}
                  </option>
                ))}
              </select>
            </Field>

            {edit.field.type !== "info" && <Switch
              on={edit.field.required}
              disabled={LOCKED_KEYS.includes(edit.field.key)}
              onChange={(v) => setEdit({ ...edit, field: { ...edit.field, required: v } })}
              label={edit.field.type === "checkbox" ? t("Без галочки отправить нельзя", "Ohne Häkchen kein Absenden") : t("Обязательный вопрос", "Pflichtfrage")}
            />}
            <Switch
              on={edit.field.enabled}
              disabled={LOCKED_KEYS.includes(edit.field.key)}
              onChange={(v) => setEdit({ ...edit, field: { ...edit.field, enabled: v } })}
              label={t("Показывать в форме", "Im Formular anzeigen")}
            />

            {problem && <p className="rounded-[14px] bg-red-50 px-4 py-3 text-[13px] font-semibold text-red-700">{problem}</p>}

            <button type="button" onClick={applyEdit} className="flex h-12 w-full items-center justify-center gap-2 rounded-[14px] bg-[#1b2431] text-[15px] font-bold text-[#ffc93c]">
              <Check size={17} />
              {t("Готово", "Fertig")}
            </button>

            {!edit.field.builtin && !edit.isNew && (
              <button type="button" onClick={() => remove(edit.field.key)} className="flex h-11 w-full items-center justify-center gap-2 text-[14px] font-semibold text-red-600">
                <Trash2 size={16} />
                {t("Удалить вопрос", "Frage löschen")}
              </button>
            )}
          </div>
        </Sheet>
      )}
    </>
  );
}