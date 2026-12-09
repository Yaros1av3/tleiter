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

export type FieldType = "text" | "textarea" | "phone" | "email" | "date" | "number" | "choice" | "multi" | "yesno" | "checkbox" | "signature" | "info";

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
  { id: "signature", ru: "Подпись (рисуется пальцем)", de: "Unterschrift (mit dem Finger)" },
  { id: "info", ru: "Текстовый блок (без ответа)", de: "Textblock (ohne Antwort)" },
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
export const COLUMN_KEYS: string[] = [...REG_FIELDS];

export const LOCKED_KEYS = ["first_name", "last_name"];

/* встроенные поля, у которых варианты ответа заданы жёстко */
export const FIXED_OPTION_KEYS = ["gender", "can_swim"];

const opt = (value: string, ru: string, de: string): FieldOption => ({ value, ru, de });

export const DEFAULT_FORM: FormField[] = [
  {"key": "first_name", "builtin": true, "type": "text", "section": "person", "label": {"ru": "Имя", "de": "Vorname"}, "required": true, "enabled": true},
  {"key": "last_name", "builtin": true, "type": "text", "section": "person", "label": {"ru": "Фамилия", "de": "Nachname"}, "required": true, "enabled": true},
  {"key": "gender", "builtin": true, "type": "choice", "section": "person", "label": {"ru": "Пол", "de": "Geschlecht"}, "required": true, "enabled": true, "options": [{"value": "m", "ru": "Парень", "de": "Junge"}, {"value": "f", "ru": "Девушка", "de": "Mädchen"}]},
  {"key": "birth_date", "builtin": true, "type": "date", "section": "person", "label": {"ru": "Дата рождения", "de": "Geburtsdatum"}, "required": true, "enabled": true},
  {"key": "tshirt_size", "builtin": true, "type": "choice", "section": "person", "label": {"ru": "Размер майки", "de": "T-Shirt-Größe"}, "required": false, "enabled": true, "options": [{"value": "XS", "ru": "XS", "de": "XS"}, {"value": "S", "ru": "S", "de": "S"}, {"value": "M", "ru": "M", "de": "M"}, {"value": "L", "ru": "L", "de": "L"}, {"value": "XL", "ru": "XL", "de": "XL"}, {"value": "XXL", "ru": "XXL", "de": "XXL"}]},
  {"key": "city", "builtin": true, "type": "text", "section": "person", "label": {"ru": "Адрес проживания", "de": "Wohnanschrift"}, "required": true, "enabled": true},
  {"key": "phone", "builtin": true, "type": "phone", "section": "person", "label": {"ru": "Твой телефон", "de": "Deine Telefonnummer"}, "required": false, "enabled": false},
  {"key": "email", "builtin": true, "type": "email", "section": "person", "label": {"ru": "Твоя почта", "de": "Deine E-Mail"}, "required": false, "enabled": false},
  {"key": "from_group", "builtin": true, "type": "text", "section": "person", "label": {"ru": "Из какой церкви или группы", "de": "Aus welcher Gemeinde oder Gruppe"}, "required": false, "enabled": false},
  {"key": "father", "builtin": true, "type": "text", "section": "parents", "label": {"ru": "Фамилия, имя и номер телефона отца", "de": "Name, Vorname des Vaters und Telefonnummer"}, "required": false, "enabled": true},
  {"key": "mother", "builtin": true, "type": "text", "section": "parents", "label": {"ru": "Фамилия, имя и номер телефона матери", "de": "Name, Vorname der Mutter und Telefonnummer"}, "required": false, "enabled": true},
  {"key": "parent_name", "builtin": true, "type": "text", "section": "parents", "label": {"ru": "Имя родителя", "de": "Name eines Elternteils"}, "required": false, "enabled": false},
  {"key": "parent_phone", "builtin": true, "type": "phone", "section": "parents", "label": {"ru": "Телефон родителя (на случай экстренной связи)", "de": "Telefon der Eltern (für Notfälle)"}, "required": false, "enabled": false},
  {"key": "insurance_holder", "builtin": true, "type": "text", "section": "parents", "label": {"ru": "Полное имя человека, на которого оформлена медицинская страховка", "de": "Hauptversicherungsnehmer (vollständige Vor- und Nachname)"}, "required": true, "enabled": true},
  {"key": "allergies", "builtin": true, "type": "textarea", "section": "health", "label": {"ru": "Есть ли аллергия на пищевые продукты или что-то другое?", "de": "Hat das Kind eine Allergie, z.B. Lebensmittel oder ähnliches?"}, "required": true, "enabled": true, "help": {"ru": "Если нет, напишите «нет»", "de": "Wenn nein, bitte „nein“ schreiben"}},
  {"key": "chronic", "builtin": true, "type": "textarea", "section": "health", "label": {"ru": "Есть ли у ребёнка хронические заболевания, особенности?", "de": "Leidet das Kind an chronischen Krankheiten?"}, "required": true, "enabled": true, "help": {"ru": "Если нет, напишите «нет»", "de": "Wenn nein, bitte „nein“ schreiben"}},
  {"key": "medications", "builtin": true, "type": "textarea", "section": "health", "label": {"ru": "Мой ребёнок принимает лекарства. Название медикаментов:", "de": "Meine Tochter/mein Sohn nimmt Medikamente ein:"}, "required": false, "enabled": true, "help": {"ru": "Лекарства выдаются только по поручению врача", "de": "Diese Medikamente dürfen nur gegen Vorlage einer Bescheinigung vom Kinderarzt verabreicht werden"}},
  {"key": "med_certificate", "builtin": true, "type": "checkbox", "section": "health", "label": {"ru": "Поручение или подтверждение врача прилагается", "de": "Bescheinigung ist vorhanden und beigelegt"}, "required": false, "enabled": true},
  {"key": "tetanus_date", "builtin": true, "type": "date", "section": "health", "label": {"ru": "Дата последней вакцинации от столбняка", "de": "Die letzte Tetanusimpfung wurde am durchgeführt"}, "required": false, "enabled": true},
  {"key": "health_notes", "builtin": true, "type": "textarea", "section": "health", "label": {"ru": "Другое, что важно знать о здоровье", "de": "Weitere wichtige Gesundheitshinweise"}, "required": false, "enabled": false},
  {"key": "diet", "builtin": true, "type": "text", "section": "health", "label": {"ru": "Особенности питания (вегетарианство и т.п.)", "de": "Besonderheiten beim Essen (vegetarisch usw.)"}, "required": false, "enabled": false},
  {"key": "can_swim", "builtin": true, "type": "choice", "section": "health", "label": {"ru": "Плавание", "de": "Schwimmen"}, "required": false, "enabled": false, "options": [{"value": "yes", "ru": "Умею", "de": "Ja"}, {"value": "limited", "ru": "Неуверенно", "de": "Unsicher"}, {"value": "no", "ru": "Не умею", "de": "Nein"}]},
  {"key": "swim_permission", "builtin": true, "type": "choice", "section": "health", "label": {"ru": "Разрешение на купание", "de": "Badeerlaubnis"}, "required": true, "enabled": true, "options": [{"value": "yes", "ru": "Мой ребёнок может участвовать в плавании", "de": "Mein Kind darf am Schwimmen teilnehmen"}, {"value": "no", "ru": "Мой ребёнок НЕ может участвовать в плавании", "de": "Mein Kind darf am Schwimmen NICHT teilnehmen"}]},
  {"key": "swim_mode", "builtin": true, "type": "choice", "section": "health", "label": {"ru": "Ребёнок может заходить в воду только", "de": "Mein Kind darf nur"}, "required": false, "enabled": true, "help": {"ru": "Это делается с моего прямого согласия.", "de": "Dies geschieht mit meiner ausdrücklichen Einwilligung."}, "options": [{"value": "alone", "ru": "Сам(а)", "de": "allein"}, {"value": "aids", "ru": "С плавательными средствами", "de": "mit Schwimmhilfen ins Wasser"}, {"value": "supervised", "ru": "Под присмотром руководства лагеря", "de": "unter Aufsicht der Campleitung"}]},
  {"key": "friend_wish", "builtin": true, "type": "text", "section": "camp", "label": {"ru": "С кем хочешь в один отряд", "de": "Mit wem möchtest du in eine Gruppe"}, "required": false, "enabled": false},
  {"key": "notes", "builtin": true, "type": "textarea", "section": "camp", "label": {"ru": "Что ещё нам важно знать", "de": "Was wir sonst wissen sollten"}, "required": false, "enabled": false},
  {"key": "rules_info", "builtin": true, "type": "info", "section": "consent", "label": {"ru": "Правила лагеря", "de": "Camp-Regeln"}, "required": false, "enabled": true, "help": {"ru": "1. Мы избегаем использования нецензурных слов и жестов, а также не плюёмся.\n2. Мы не причиняем никому обиды и не насмехаемся над другими.\n3. Мы не угрожаем и не наносим вред другим участникам.\n4. Опасные предметы, такие как ножи, зажигалки и прочее, оставляем дома.\n5. Мы не берём чужие вещи без разрешения и относимся к ним бережно.\n6. Мы поддерживаем чистоту и порядок, убирая за собой и выбрасывая мусор в мусорные контейнеры.\n7. Мы проявляем уважение к другим участникам и следуем указаниям руководителей.\n8. Мы не проводим время в телефонах.\n\nПросим не давать ребёнку никаких электронных устройств, кроме мобильного телефона. Мы не несём ответственности за потерю или повреждение личных вещей вашего ребёнка.", "de": "1. Wir vermeiden die Verwendung von Schimpfwörtern und obszönen Gesten und spucken nicht.\n2. Wir beleidigen niemanden und machen uns nicht über andere lustig.\n3. Wir bedrohen niemanden und fügen anderen Teilnehmerinnen und Teilnehmern keinen Schaden zu.\n4. Gefährliche Gegenstände wie Messer, Feuerzeuge und Ähnliches lassen wir zu Hause.\n5. Wir nehmen keine fremden Sachen ohne Erlaubnis und gehen sorgfältig mit ihnen um.\n6. Wir achten auf Sauberkeit und Ordnung, räumen hinter uns auf und werfen Müll in die dafür vorgesehenen Abfallbehälter.\n7. Wir respektieren andere Teilnehmer und befolgen die Anweisungen der Campleitung.\n8. Wir verbringen keine Zeit an unseren Handys.\n\nBitte geben Sie Ihrem Kind keine elektronischen Geräte außer einem Handy mit. Wir übernehmen keine Verantwortung für den Verlust oder die Beschädigung persönlicher Gegenstände Ihres Kindes."}},
  {"key": "rules_accepted", "builtin": true, "type": "checkbox", "section": "consent", "label": {"ru": "Мы ознакомились с правилами лагеря и обсудили их с ребёнком.", "de": "Wir kennen die Camp-Regeln und haben sie mit unserem Kind besprochen."}, "required": true, "enabled": true},
  {"key": "consent_doctor", "builtin": true, "type": "checkbox", "section": "consent", "label": {"ru": "Мы согласны, что наш ребёнок в случае болезни может быть отведён к врачу, и даём согласие на транспортировку (в экстренных случаях будет вызвана скорая помощь).", "de": "Wir sind damit einverstanden, dass unser Kind im Krankheitsfall einem Arzt vorgestellt werden kann und erteilen die Transportgenehmigung (in Notfällen wird immer ein Rettungswagen gerufen)."}, "required": true, "enabled": true},
  {"key": "consent_xray", "builtin": true, "type": "checkbox", "section": "consent", "label": {"ru": "Мы даём согласие на рентген нашего ребёнка в случае необходимости.", "de": "Wir sind damit einverstanden, dass unser Kind im Notfall geröntgt werden darf."}, "required": true, "enabled": true},
  {"key": "consent_pickup", "builtin": true, "type": "checkbox", "section": "consent", "label": {"ru": "Мы обязуемся забрать нашего ребёнка из лагеря в максимально короткие сроки, если это будет необходимо по состоянию его здоровья или по дисциплинарным причинам (например, нарушение правил внутреннего распорядка).", "de": "Wir verpflichten uns, unser Kind schnellstmöglich aus dem Camp abzuholen, falls dies aus gesundheitlichen Gründen oder aus Gründen der Disziplin (u.a. Verstoß gegen die Hausordnung) notwendig sein sollte."}, "required": true, "enabled": true},
  {"key": "consent_data", "builtin": true, "type": "checkbox", "section": "consent", "label": {"ru": "Политика конфиденциальности: мы согласны, что указанные выше персональные данные будут сохранены в целях проведения подросткового лагеря.", "de": "Datenschutzerklärung: Wir erklären uns einverstanden, dass die oben angegebenen personenbezogenen Daten zum Zweck der Durchführung des Teenagercamps gespeichert werden."}, "required": true, "enabled": true},
  {"key": "photo_consent", "builtin": true, "type": "checkbox", "section": "consent", "label": {"ru": "Мы согласны, что наш ребёнок может быть сфотографирован или заснят на видео.", "de": "Wir sind damit einverstanden, dass unser Kind fotografiert oder gefilmt werden darf."}, "required": false, "enabled": true},
  {"key": "signature", "builtin": true, "type": "signature", "section": "consent", "label": {"ru": "Подпись родителя", "de": "Unterschrift der Eltern"}, "required": true, "enabled": true, "help": {"ru": "Нарисуйте подпись пальцем. Подпись подтверждает все согласия выше и разрешение на купание. Дата подписи сохраняется автоматически.", "de": "Bitte mit dem Finger unterschreiben. Die Unterschrift bestätigt alle Einverständnisse oben und die Badeerlaubnis. Das Datum wird automatisch gespeichert."}},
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
        help: raw.help && (str(raw.help.ru, 3000) || str(raw.help.de, 3000)) ? { ru: str(raw.help.ru, 3000), de: str(raw.help.de, 3000) } : base.help,
        required: locked ? true : typeof raw.required === "boolean" ? raw.required : base.required,
        enabled: locked ? true : typeof raw.enabled === "boolean" ? raw.enabled : base.enabled,
        section: VALID_SECTIONS.includes(raw.section as SectionId) ? (raw.section as SectionId) : base.section,
      };
      if (base.options && !FIXED_OPTION_KEYS.includes(key)) {
        const options = cleanOptions(raw.options);
        field.options = options.length > 0 ? options : base.options;
      }
      if (raw.help && !str(raw.help.ru, 3000) && !str(raw.help.de, 3000)) field.help = undefined;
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
    const hr = str(raw.help?.ru, 3000);
    const hd = str(raw.help?.de, 3000);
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