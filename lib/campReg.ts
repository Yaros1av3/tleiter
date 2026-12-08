/* Общие настройки регистрации в лагерь (используются на сервере и в браузере) */

export type RegStatus = "new" | "confirmed" | "waitlist" | "declined";

export const REG_STATUS: Record<RegStatus, { ru: string; de: string; cls: string }> = {
  new: { ru: "Новая", de: "Neu", cls: "bg-[#fff4d1] text-[#9a6b00]" },
  confirmed: { ru: "Подтверждена", de: "Bestätigt", cls: "bg-emerald-50 text-emerald-800" },
  waitlist: { ru: "Лист ожидания", de: "Warteliste", cls: "bg-sky-50 text-sky-800" },
  declined: { ru: "Отклонена", de: "Abgelehnt", cls: "bg-[#eef0f2] text-[#667085]" },
};

export const SHIRT_SIZES = ["XS", "S", "M", "L", "XL", "XXL"];

export const SWIM: Record<string, { ru: string; de: string }> = {
  yes: { ru: "Умеет плавать", de: "Kann schwimmen" },
  limited: { ru: "Плавает неуверенно", de: "Schwimmt unsicher" },
  no: { ru: "Не умеет плавать", de: "Kann nicht schwimmen" },
};

/* Поля заявки, которые можно сохранять (служитель и публичная форма) */
export const REG_FIELDS = [
  "first_name",
  "last_name",
  "birth_date",
  "gender",
  "phone",
  "email",
  "city",
  "parent_name",
  "parent_phone",
  "from_group",
  "allergies",
  "medications",
  "health_notes",
  "diet",
  "can_swim",
  "tshirt_size",
  "friend_wish",
  "notes",
  "photo_consent",
  "rules_accepted",
] as const;

export const STAFF_ONLY_FIELDS = ["status", "internal_note", "paid_amount"] as const;

export function ageOn(birth: string | null | undefined, on?: string | null): number | null {
  if (!birth) return null;
  const b = new Date(`${birth}T12:00:00Z`);
  const ref = on ? new Date(`${on}T12:00:00Z`) : new Date();
  if (Number.isNaN(b.getTime())) return null;
  let age = ref.getUTCFullYear() - b.getUTCFullYear();
  const m = ref.getUTCMonth() - b.getUTCMonth();
  if (m < 0 || (m === 0 && ref.getUTCDate() < b.getUTCDate())) age--;
  return age;
}

export const isPhoneLike = (v: string) => /^[+\d][\d\s()\-/.]{5,24}$/.test(v.trim());
export const isEmailLike = (v: string) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v.trim());

/* ===================== КОНСТРУКТОР ФОРМЫ ===================== */

export type FieldType = "text" | "textarea" | "phone" | "email" | "date" | "number" | "choice" | "multi" | "yesno" | "checkbox";

export type SectionId = "person" | "parents" | "health" | "camp" | "consent";

export const SECTIONS: { id: SectionId; ru: string; de: string }[] = [
  { id: "person", ru: "О подростке", de: "Über den Teen" },
  { id: "parents", ru: "Родители", de: "Eltern" },
  { id: "health", ru: "Здоровье и питание", de: "Gesundheit und Essen" },
  { id: "camp", ru: "Для лагеря", de: "Fürs Camp" },
  { id: "consent", ru: "Согласия", de: "Einverständnis" },
];

export const FIELD_TYPES: { id: FieldType; ru: string; de: string }[] = [
  { id: "text", ru: "Короткий ответ", de: "Kurze Antwort" },
  { id: "textarea", ru: "Длинный ответ", de: "Langer Text" },
  { id: "choice", ru: "Один вариант из списка", de: "Eine Auswahl" },
  { id: "multi", ru: "Несколько вариантов", de: "Mehrfachauswahl" },
  { id: "yesno", ru: "Да или нет", de: "Ja oder Nein" },
  { id: "checkbox", ru: "Галочка (согласие)", de: "Häkchen (Zustimmung)" },
  { id: "date", ru: "Дата", de: "Datum" },
  { id: "number", ru: "Число", de: "Zahl" },
  { id: "phone", ru: "Телефон", de: "Telefon" },
  { id: "email", ru: "Почта", de: "E-Mail" },
];

export type FieldOption = { value: string; ru: string; de: string };

export type FormField = {
  key: string;
  builtin: boolean;
  type: FieldType;
  section: SectionId;
  label: { ru: string; de: string };
  help?: { ru: string; de: string };
  required: boolean;
  enabled: boolean;
  options?: FieldOption[];
};

/* ключи, которые нельзя ни скрыть, ни сделать необязательными */
export const LOCKED_KEYS = ["first_name", "last_name"];

/* встроенные поля, у которых варианты ответа заданы жёстко */
export const FIXED_OPTION_KEYS = ["gender", "can_swim"];

const opt = (value: string, ru: string, de: string): FieldOption => ({ value, ru, de });

export const DEFAULT_FORM: FormField[] = [
  { key: "first_name", builtin: true, type: "text", section: "person", label: { ru: "Имя", de: "Vorname" }, required: true, enabled: true },
  { key: "last_name", builtin: true, type: "text", section: "person", label: { ru: "Фамилия", de: "Nachname" }, required: true, enabled: true },
  {
    key: "gender",
    builtin: true,
    type: "choice",
    section: "person",
    label: { ru: "Пол", de: "Geschlecht" },
    required: true,
    enabled: true,
    options: [opt("m", "Парень", "Junge"), opt("f", "Девушка", "Mädchen")],
  },
  { key: "birth_date", builtin: true, type: "date", section: "person", label: { ru: "Дата рождения", de: "Geburtsdatum" }, required: true, enabled: true },
  { key: "city", builtin: true, type: "text", section: "person", label: { ru: "Город", de: "Wohnort" }, required: false, enabled: true },
  { key: "phone", builtin: true, type: "phone", section: "person", label: { ru: "Твой телефон", de: "Deine Telefonnummer" }, required: false, enabled: true },
  { key: "email", builtin: true, type: "email", section: "person", label: { ru: "Твоя почта", de: "Deine E-Mail" }, required: false, enabled: true },
  {
    key: "from_group",
    builtin: true,
    type: "text",
    section: "person",
    label: { ru: "Из какой церкви или группы", de: "Aus welcher Gemeinde oder Gruppe" },
    required: false,
    enabled: true,
  },
  { key: "parent_name", builtin: true, type: "text", section: "parents", label: { ru: "Имя родителя", de: "Name eines Elternteils" }, required: true, enabled: true },
  {
    key: "parent_phone",
    builtin: true,
    type: "phone",
    section: "parents",
    label: { ru: "Телефон родителя (на случай экстренной связи)", de: "Telefon der Eltern (für Notfälle)" },
    required: true,
    enabled: true,
  },
  {
    key: "allergies",
    builtin: true,
    type: "textarea",
    section: "health",
    label: { ru: "Аллергии", de: "Allergien" },
    help: { ru: "Если нет, оставь пустым", de: "Wenn keine, leer lassen" },
    required: false,
    enabled: true,
  },
  {
    key: "medications",
    builtin: true,
    type: "textarea",
    section: "health",
    label: { ru: "Лекарства, которые нужно принимать", de: "Medikamente, die genommen werden müssen" },
    required: false,
    enabled: true,
  },
  {
    key: "health_notes",
    builtin: true,
    type: "textarea",
    section: "health",
    label: { ru: "Другое, что важно знать о здоровье", de: "Weitere wichtige Gesundheitshinweise" },
    required: false,
    enabled: true,
  },
  {
    key: "diet",
    builtin: true,
    type: "text",
    section: "health",
    label: { ru: "Особенности питания (вегетарианство и т.п.)", de: "Besonderheiten beim Essen (vegetarisch usw.)" },
    required: false,
    enabled: true,
  },
  {
    key: "can_swim",
    builtin: true,
    type: "choice",
    section: "health",
    label: { ru: "Плавание", de: "Schwimmen" },
    required: false,
    enabled: true,
    options: [opt("yes", "Умею", "Ja"), opt("limited", "Неуверенно", "Unsicher"), opt("no", "Не умею", "Nein")],
  },
  {
    key: "tshirt_size",
    builtin: true,
    type: "choice",
    section: "camp",
    label: { ru: "Размер футболки", de: "T-Shirt-Größe" },
    required: false,
    enabled: true,
    options: SHIRT_SIZES.map((s) => opt(s, s, s)),
  },
  {
    key: "friend_wish",
    builtin: true,
    type: "text",
    section: "camp",
    label: { ru: "С кем хочешь в один отряд", de: "Mit wem möchtest du in eine Gruppe" },
    required: false,
    enabled: true,
  },
  {
    key: "notes",
    builtin: true,
    type: "textarea",
    section: "camp",
    label: { ru: "Что ещё нам важно знать", de: "Was wir sonst wissen sollten" },
    required: false,
    enabled: true,
  },
  {
    key: "rules_accepted",
    builtin: true,
    type: "checkbox",
    section: "consent",
    label: { ru: "Мы ознакомились с правилами лагеря и согласны с ними.", de: "Wir kennen die Camp-Regeln und sind damit einverstanden." },
    required: true,
    enabled: true,
  },
  {
    key: "photo_consent",
    builtin: true,
    type: "checkbox",
    section: "consent",
    label: {
      ru: "Разрешаем фотографировать и использовать фото из лагеря в служении.",
      de: "Wir erlauben Fotos im Camp und deren Verwendung in der Gemeindearbeit.",
    },
    required: false,
    enabled: true,
  },
];

const VALID_TYPES = FIELD_TYPES.map((x) => x.id);
const VALID_SECTIONS = SECTIONS.map((x) => x.id);
const str = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");

function cleanOptions(raw: unknown): FieldOption[] {
  if (!Array.isArray(raw)) return [];
  const out: FieldOption[] = [];
  for (const item of raw.slice(0, 30)) {
    const o = item as Partial<FieldOption>;
    const ru = str(o?.ru, 80);
    const de = str(o?.de, 80);
    const value = str(o?.value, 60) || ru || de;
    if (!value || (!ru && !de)) continue;
    if (out.some((x) => x.value === value)) continue;
    out.push({ value, ru: ru || de, de: de || ru });
  }
  return out;
}

/*
 * Собирает рабочую форму: стандартные поля + то, что настроил организатор.
 * Работает и на сервере (проверка), и в браузере (показ формы и конструктор).
 */
export function resolveForm(stored: unknown): FormField[] {
  const defaults = new Map(DEFAULT_FORM.map((f) => [f.key, f]));
  const list = Array.isArray(stored) ? (stored as Partial<FormField>[]) : [];
  const out: FormField[] = [];
  const seen = new Set<string>();

  for (const raw of list) {
    const key = str(raw?.key, 40);
    if (!key || seen.has(key)) continue;
    const base = defaults.get(key);

    if (base) {
      const locked = LOCKED_KEYS.includes(key);
      const field: FormField = {
        ...base,
        label: {
          ru: str(raw.label?.ru, 200) || base.label.ru,
          de: str(raw.label?.de, 200) || base.label.de,
        },
        help: raw.help && (str(raw.help.ru, 300) || str(raw.help.de, 300)) ? { ru: str(raw.help.ru, 300), de: str(raw.help.de, 300) } : base.help,
        required: locked ? true : typeof raw.required === "boolean" ? raw.required : base.required,
        enabled: locked ? true : typeof raw.enabled === "boolean" ? raw.enabled : base.enabled,
        section: VALID_SECTIONS.includes(raw.section as SectionId) ? (raw.section as SectionId) : base.section,
      };
      if (base.options && !FIXED_OPTION_KEYS.includes(key)) {
        const options = cleanOptions(raw.options);
        field.options = options.length > 0 ? options : base.options;
      }
      if (raw.help && !str(raw.help.ru, 300) && !str(raw.help.de, 300)) field.help = undefined;
      out.push(field);
      seen.add(key);
      continue;
    }

    /* свой вопрос */
    if (!key.startsWith("c_") || !VALID_TYPES.includes(raw.type as FieldType)) continue;
    const ru = str(raw.label?.ru, 200);
    const de = str(raw.label?.de, 200);
    if (!ru && !de) continue;
    const type = raw.type as FieldType;
    const field: FormField = {
      key,
      builtin: false,
      type,
      section: VALID_SECTIONS.includes(raw.section as SectionId) ? (raw.section as SectionId) : "camp",
      label: { ru: ru || de, de: de || ru },
      required: raw.required === true,
      enabled: raw.enabled !== false,
    };
    const hr = str(raw.help?.ru, 300);
    const hd = str(raw.help?.de, 300);
    if (hr || hd) field.help = { ru: hr || hd, de: hd || hr };
    if (type === "choice" || type === "multi") {
      field.options = cleanOptions(raw.options);
      if (field.options.length === 0) continue;
    }
    out.push(field);
    seen.add(key);
  }

  /* новые стандартные поля, которых ещё нет в сохранённой форме, добавляем на их место по умолчанию */
  DEFAULT_FORM.forEach((base, index) => {
    if (seen.has(base.key)) return;
    const prevKey = DEFAULT_FORM[index - 1]?.key;
    const at = prevKey ? out.findIndex((f) => f.key === prevKey) : -1;
    const copy = { ...base };
    if (at >= 0) out.splice(at + 1, 0, copy);
    else out.push(copy);
  });

  return out;
}

export const newFieldKey = () => `c_${Math.random().toString(36).slice(2, 9)}`;

export type AnswerValue = string | string[] | boolean;
export type StoredAnswer = { l: { ru: string; de: string }; v: AnswerValue };

export function answerText(value: AnswerValue, field: Pick<FormField, "type" | "options">, isRu: boolean): string {
  if (typeof value === "boolean") return value ? (isRu ? "Да" : "Ja") : isRu ? "Нет" : "Nein";
  const pick = (v: string) => {
    if (field.type === "yesno") return v === "yes" ? (isRu ? "Да" : "Ja") : isRu ? "Нет" : "Nein";
    const o = field.options?.find((x) => x.value === v);
    return o ? (isRu ? o.ru : o.de) : v;
  };
  return Array.isArray(value) ? value.map(pick).join(", ") : pick(String(value));
}