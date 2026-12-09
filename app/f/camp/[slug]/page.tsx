"use client";

import { use, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Check, CheckCircle2, Download, FileUp, Loader2, MapPin, CalendarDays } from "lucide-react";

import { supabase } from "@/lib/supabase";
import { SECTIONS, isEmailLike, isPhoneLike, type AnswerValue, type FormField } from "@/lib/campReg";

type Lang = "de" | "ru";

type Doc = {
  id: number;
  title: string;
  description: string | null;
  url: string | null;
  file_name: string | null;
  needs_upload: boolean;
  required: boolean;
};

type Info = {
  camp: {
    title: string;
    theme: string | null;
    start_date: string | null;
    end_date: string | null;
    location: string | null;
    price: number | null;
    intro_ru: string | null;
    intro_de: string | null;
    deadline: string | null;
  };
  open: boolean;
  form: FormField[];
  documents: Doc[];
};

const MAX_FILE = 10 * 1024 * 1024;

const inputCls =
  "block w-full rounded-2xl border border-[#e2dcc8] bg-white px-4 py-3.5 text-[16px] text-[#1b2431] outline-none transition placeholder:text-[#a8a493] focus:border-[#1b2431] focus:ring-4 focus:ring-[#ffc93c]/30";

function fmtDate(date: string | null, lang: Lang, opts: Intl.DateTimeFormatOptions) {
  if (!date) return "";
  return new Date(`${date}T12:00:00Z`).toLocaleDateString(lang === "ru" ? "ru-RU" : "de-DE", { timeZone: "UTC", ...opts });
}

function Card({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="rounded-[24px] border border-[#ece6d3] bg-white p-5 shadow-[0_2px_10px_rgba(27,36,49,0.04)]">
      <h2 className="mb-3.5 text-[17px] font-extrabold tracking-[-0.01em]">{title}</h2>
      <div className="space-y-3.5">{children}</div>
    </section>
  );
}

function Label({ id, text, help, required, children }: { id?: string; text: string; help?: string; required?: boolean; children: ReactNode }) {
  return (
    <div id={id} className="block scroll-mt-24">
      <span className="mb-1.5 block text-[13px] font-semibold text-[#5b5a50]">
        {text}
        {required && <span className="text-[#c2410c]"> *</span>}
      </span>
      {help && <span className="-mt-1 mb-1.5 block text-[12px] leading-snug text-[#8a8678]">{help}</span>}
      {children}
    </div>
  );
}

function Chips({
  value,
  options,
  onChange,
}: {
  value: string[];
  options: { value: string; label: string }[];
  onChange: (v: string) => void;
}) {
  return (
    <div className="flex flex-wrap gap-2">
      {options.map((o) => {
        const on = value.includes(o.value);
        return (
          <button
            key={o.value}
            type="button"
            onClick={() => onChange(o.value)}
            className={
              "flex h-11 min-w-[64px] items-center justify-center gap-1.5 rounded-full px-4 text-[14px] font-bold transition " +
              (on ? "bg-[#1b2431] text-white" : "bg-white text-[#5b5a50] ring-1 ring-[#e2dcc8]")
            }
          >
            {on && <Check size={14} className="text-[#ffc93c]" />}
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

function Check2({ on, onChange, children }: { on: boolean; onChange: (v: boolean) => void; children: ReactNode }) {
  return (
    <button
      type="button"
      onClick={() => onChange(!on)}
      className={
        "flex w-full items-start gap-3 rounded-2xl border px-4 py-3 text-left text-[14px] leading-snug transition " +
        (on ? "border-[#1b2431] bg-[#fff4d1]" : "border-[#e2dcc8] bg-white")
      }
    >
      <span
        className={
          "mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md border-2 " +
          (on ? "border-[#1b2431] bg-[#1b2431]" : "border-[#c8c2ac]")
        }
      >
        {on && <Check size={13} strokeWidth={4} className="text-[#ffc93c]" />}
      </span>
      <span>{children}</span>
    </button>
  );
}

/* ===================== ЧЕРНОВИК: ответы и файлы остаются на устройстве ===================== */

const DRAFT_TTL = 60 * 24 * 3600 * 1000;

/* Подпись пальцем: рисуем на canvas, результат хранится как PNG (data URL) */
function SignaturePad({ value, onChange, clearText, hint }: { value: string; onChange: (v: string) => void; clearText: string; hint: string }) {
  const ref = useRef<HTMLCanvasElement | null>(null);
  const drawing = useRef(false);
  const last = useRef<{ x: number; y: number } | null>(null);
  const dirty = useRef(false);

  // рисуем сохранённую подпись (например из черновика) на пустом холсте
  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    const ctx = c.getContext("2d");
    if (!ctx) return;
    ctx.clearRect(0, 0, c.width, c.height);
    if (value) {
      const img = new Image();
      img.onload = () => ctx.drawImage(img, 0, 0, c.width, c.height);
      img.src = value;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function pos(e: React.PointerEvent<HTMLCanvasElement>) {
    const c = ref.current!;
    const r = c.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * c.width, y: ((e.clientY - r.top) / r.height) * c.height };
  }
  function down(e: React.PointerEvent<HTMLCanvasElement>) {
    e.preventDefault();
    ref.current?.setPointerCapture(e.pointerId);
    drawing.current = true;
    last.current = pos(e);
    const ctx = ref.current!.getContext("2d")!;
    ctx.fillStyle = "#1b2431";
    ctx.beginPath();
    ctx.arc(last.current.x, last.current.y, 1.6, 0, Math.PI * 2);
    ctx.fill();
    dirty.current = true;
  }
  function move(e: React.PointerEvent<HTMLCanvasElement>) {
    if (!drawing.current || !last.current) return;
    e.preventDefault();
    const p = pos(e);
    const ctx = ref.current!.getContext("2d")!;
    ctx.strokeStyle = "#1b2431";
    ctx.lineWidth = 3.2;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.beginPath();
    ctx.moveTo(last.current.x, last.current.y);
    ctx.lineTo(p.x, p.y);
    ctx.stroke();
    last.current = p;
  }
  function up() {
    if (!drawing.current) return;
    drawing.current = false;
    last.current = null;
    if (dirty.current && ref.current) onChange(ref.current.toDataURL("image/png"));
  }
  function clear() {
    const c = ref.current;
    c?.getContext("2d")?.clearRect(0, 0, c.width, c.height);
    dirty.current = false;
    onChange("");
  }

  return (
    <div>
      <div className="relative overflow-hidden rounded-2xl border border-[#e2dcc8] bg-white">
        <canvas
          ref={ref}
          width={720}
          height={260}
          className="block h-[150px] w-full touch-none"
          onPointerDown={down}
          onPointerMove={move}
          onPointerUp={up}
          onPointerCancel={up}
          onPointerLeave={up}
        />
        {!value && <span className="pointer-events-none absolute inset-0 flex items-center justify-center text-[13px] text-[#b5b09b]">{hint}</span>}
        <span className="pointer-events-none absolute inset-x-5 bottom-8 border-b border-dashed border-[#e2dcc8]" />
      </div>
      <button type="button" onClick={clear} className="mt-2 h-9 rounded-full bg-[#faf8f3] px-4 text-[13px] font-semibold ring-1 ring-[#e2dcc8]">
        {clearText}
      </button>
    </div>
  );
}

const draftKey = (slug: string) => `camp-draft:${slug}`;

type Values = Record<string, AnswerValue>;

function idb(): Promise<IDBDatabase | null> {
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open("camp-drafts", 1);
      req.onupgradeneeded = () => req.result.createObjectStore("files");
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function idbPut(key: string, file: File) {
  const db = await idb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction("files", "readwrite");
      tx.objectStore("files").put({ name: file.name, type: file.type, blob: file, at: Date.now() }, key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
  db.close();
}

async function idbGet(key: string): Promise<File | null> {
  const db = await idb();
  if (!db) return null;
  const out = await new Promise<File | null>((resolve) => {
    try {
      const req = db.transaction("files").objectStore("files").get(key);
      req.onsuccess = () => {
        const r = req.result as { name: string; type: string; blob: Blob; at: number } | undefined;
        resolve(r && Date.now() - r.at < DRAFT_TTL ? new File([r.blob], r.name, { type: r.type }) : null);
      };
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
  db.close();
  return out;
}

async function idbDel(prefix: string) {
  const db = await idb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction("files", "readwrite");
      const store = tx.objectStore("files");
      const req = store.openCursor();
      req.onsuccess = () => {
        const c = req.result;
        if (!c) return;
        if (String(c.key).startsWith(prefix)) c.delete();
        c.continue();
      };
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
  db.close();
}

function isoFromParts(d: string, m: string, y: string) {
  const dd = Number(d);
  const mm = Number(m);
  const yy = Number(y);
  if (!dd || !mm || yy < 1950) return "";
  const iso = `${String(yy).padStart(4, "0")}-${String(mm).padStart(2, "0")}-${String(dd).padStart(2, "0")}`;
  const check = new Date(`${iso}T12:00:00Z`);
  return !Number.isNaN(check.getTime()) && check.toISOString().slice(0, 10) === iso ? iso : "";
}

export default function CampRegisterPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = use(params);

  const [lang, setLang] = useState<Lang>("de");
  const L = (ru: string, de: string) => (lang === "ru" ? ru : de);

  const [info, setInfo] = useState<Info | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "missing" | "error">("loading");

  const [values, setValues] = useState<Values>({});
  const [website, setWebsite] = useState("");
  const setVal = (key: string, v: AnswerValue) => setValues((cur) => ({ ...cur, [key]: v }));

  const [files, setFiles] = useState<Record<number, File | null>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState<null | "new" | "waitlist">(null);
  const [restored, setRestored] = useState(false);
  const openedAt = useRef(Date.now());
  const draftLoaded = useRef(false);

  useEffect(() => {
    try {
      const saved = localStorage.getItem("form-lang");
      if (saved === "de" || saved === "ru") {
        setLang(saved);
        return;
      }
    } catch {
      /* ignore */
    }
    if (navigator.language?.toLowerCase().startsWith("ru")) setLang("ru");
  }, []);

  function changeLang(next: Lang) {
    setLang(next);
    try {
      localStorage.setItem("form-lang", next);
    } catch {
      /* ignore */
    }
  }

  /* загрузка формы + возврат сохранённого черновика */
  useEffect(() => {
    let alive = true;
    (async () => {
      const res = await fetch(`/api/camp-register?slug=${encodeURIComponent(slug)}`, { cache: "no-store" }).catch(() => null);
      if (!alive) return;
      if (!res) return setState("error");
      if (res.status === 404) return setState("missing");
      if (!res.ok) return setState("error");
      const data = (await res.json()) as Info;
      if (!alive) return;

      try {
        const raw = localStorage.getItem(draftKey(slug));
        if (raw) {
          const draft = JSON.parse(raw) as { v?: Values; t?: number };
          if (draft.v && draft.t && Date.now() - draft.t < DRAFT_TTL) {
            setValues(draft.v);
            setRestored(Object.keys(draft.v).length > 0);
          }
        }
      } catch {
        /* черновика нет или он повреждён */
      }

      const restoredFiles: Record<number, File | null> = {};
      for (const d of data.documents) {
        if (!d.needs_upload) continue;
        const file = await idbGet(`${slug}:${d.id}`);
        if (file) restoredFiles[d.id] = file;
      }
      if (!alive) return;
      if (Object.keys(restoredFiles).length > 0) {
        setFiles(restoredFiles);
        setRestored(true);
      }

      draftLoaded.current = true;
      setInfo(data);
      setState("ready");
    })();
    return () => {
      alive = false;
    };
  }, [slug]);

  /* автосохранение ответов */
  useEffect(() => {
    if (!draftLoaded.current || done) return;
    const timer = window.setTimeout(() => {
      try {
        localStorage.setItem(draftKey(slug), JSON.stringify({ v: values, t: Date.now() }));
      } catch {
        /* память браузера недоступна */
      }
    }, 400);
    return () => window.clearTimeout(timer);
  }, [values, slug, done]);

  function pickFile(docId: number, file: File | null) {
    setFiles((cur) => ({ ...cur, [docId]: file }));
    if (file) void idbPut(`${slug}:${docId}`, file);
    else void idbDel(`${slug}:${docId}`);
  }

  async function clearDraft() {
    if (!window.confirm(L("Очистить все ответы и файлы?", "Alle Antworten und Dateien löschen?"))) return;
    try {
      localStorage.removeItem(draftKey(slug));
    } catch {
      /* ignore */
    }
    await idbDel(`${slug}:`);
    setValues({});
    setFiles({});
    setRestored(false);
    setError("");
  }

  const fields = useMemo(() => (info?.form ?? []).filter((f) => f.enabled), [info]);

  const labelOf = (f: FormField) => (lang === "ru" ? f.label.ru : f.label.de);
  const helpOf = (f: FormField) => (f.help ? (lang === "ru" ? f.help.ru : f.help.de) : undefined);

  const birthIso = useCallback(
    () => isoFromParts(String(values.__bd ?? ""), String(values.__bm ?? ""), String(values.__by ?? "")),
    [values],
  );

  /* значение поля для отправки и проверки */
  const valueOf = useCallback(
    (f: FormField): AnswerValue | undefined => (f.key === "birth_date" ? birthIso() : values[f.key]),
    [values, birthIso],
  );

  function check(f: FormField): string | null {
    const v = valueOf(f);
    const empty = v === undefined || v === "" || v === false || (Array.isArray(v) && v.length === 0);
    if (f.type === "info") return null;
    if (f.type === "checkbox") return f.required && v !== true ? "required" : null;
    if (f.type === "signature") return f.required && !v ? "required" : null;
    if (empty) {
      if (f.key === "birth_date" && (values.__bd || values.__bm || values.__by)) return "date";
      return f.required ? "required" : null;
    }
    const s = String(v);
    if ((f.type === "text" || f.type === "textarea") && /[\u0400-\u04FF]/.test(s)) return "german";
    if (f.type === "phone" && !isPhoneLike(s)) return "phone";
    if (f.type === "email" && !isEmailLike(s)) return "email";
    if (f.type === "number" && !Number.isFinite(Number(s.replace(",", ".")))) return "number";
    if (f.type === "date" && !/^\d{4}-\d{2}-\d{2}$/.test(s)) return "date";
    return null;
  }

  function codeText(code: string, f?: FormField): string {
    const name = f ? labelOf(f).replace(/\s*\(.*\)\s*$/, "") : "";
    switch (code) {
      case "required":
        return f?.type === "checkbox"
          ? L("Нужно поставить галочку: ", "Bitte bestätigen: ") + name
          : L("Заполни поле: ", "Bitte ausfüllen: ") + name;
      case "german":
        return L("Пожалуйста, пиши ответ по-немецки или латинскими буквами: ", "Bitte auf Deutsch bzw. mit lateinischen Buchstaben antworten: ") + name;
      case "phone":
        return L("Проверь номер телефона: ", "Bitte die Telefonnummer prüfen: ") + name;
      case "email":
        return L("Проверь адрес почты: ", "Bitte die E-Mail-Adresse prüfen: ") + name;
      case "date":
        return L("Проверь дату: ", "Bitte das Datum prüfen: ") + name;
      case "number":
        return L("Нужно число: ", "Bitte eine Zahl eingeben: ") + name;
      case "fast":
        return L("Слишком быстро. Попробуй ещё раз.", "Zu schnell. Bitte noch einmal versuchen.");
      case "closed":
        return L("Приём заявок закрыт.", "Die Anmeldung ist geschlossen.");
      case "files":
        return L("Загрузи обязательные документы.", "Bitte die erforderlichen Dokumente hochladen.");
      default:
        return L("Не получилось. Попробуй ещё раз.", "Das hat nicht geklappt. Bitte noch einmal versuchen.");
    }
  }

  function focusField(key: string) {
    window.setTimeout(() => document.getElementById(`f-${key}`)?.scrollIntoView({ behavior: "smooth", block: "center" }), 50);
  }

  async function submit() {
    if (!info || busy) return;
    setError("");

    for (const f of fields) {
      const code = check(f);
      if (code) {
        setError(codeText(code, f));
        focusField(f.key);
        return;
      }
    }

    for (const d of info.documents) {
      if (d.needs_upload && d.required && !files[d.id]) return setError(codeText("files"));
      const file = files[d.id];
      if (file && file.size > MAX_FILE) return setError(L("Файл слишком большой (максимум 10 МБ).", "Die Datei ist zu groß (maximal 10 MB)."));
    }

    const payload: Record<string, unknown> = {};
    for (const f of fields) {
      const v = valueOf(f);
      if (v !== undefined) payload[f.key] = v;
    }

    setBusy(true);
    const chosen = info.documents.filter((d) => files[d.id]).map((d) => ({ document_id: d.id, name: files[d.id]!.name }));
    const res = await fetch("/api/camp-register", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        slug,
        lang,
        elapsed: Math.round((Date.now() - openedAt.current) / 1000),
        website,
        values: payload,
        files: chosen,
      }),
    }).catch(() => null);

    if (!res || !res.ok) {
      setBusy(false);
      const j = res ? await res.json().catch(() => ({})) : {};
      const field = fields.find((f) => f.key === j.key);
      setError(codeText(String(j.error ?? ""), field));
      if (field) focusField(field.key);
      return;
    }
    const out = (await res.json()) as { status?: "new" | "waitlist"; uploads?: { document_id: number; path: string; token: string }[] };

    let failedUploads = 0;
    for (const u of out.uploads ?? []) {
      const file = files[u.document_id];
      if (!file) continue;
      const up = await supabase.storage.from("camp-files").uploadToSignedUrl(u.path, u.token, file);
      if (up.error) failedUploads++;
    }
    setBusy(false);
    setDone(out.status === "waitlist" ? "waitlist" : "new");

    /* заявка принята: черновик больше не нужен */
    try {
      localStorage.removeItem(draftKey(slug));
    } catch {
      /* ignore */
    }
    void idbDel(`${slug}:`);

    if (failedUploads > 0)
      setError(L("Заявка принята, но некоторые файлы не загрузились. Отправь их служителям лично.", "Die Anmeldung ist angekommen, aber einige Dateien wurden nicht hochgeladen. Bitte sende sie den Mitarbeitern direkt."));
  }

  const camp = info?.camp;
  const intro = camp ? (lang === "ru" ? camp.intro_ru : camp.intro_de) || (lang === "ru" ? camp.intro_de : camp.intro_ru) : null;
  const dates = camp?.start_date
    ? camp.end_date && camp.end_date !== camp.start_date
      ? `${fmtDate(camp.start_date, lang, { day: "numeric", month: "long" })} – ${fmtDate(camp.end_date, lang, { day: "numeric", month: "long", year: "numeric" })}`
      : fmtDate(camp.start_date, lang, { day: "numeric", month: "long", year: "numeric" })
    : "";

  /* ---------- одно поле формы ---------- */
  function renderField(f: FormField) {
    const text = labelOf(f);
    const help = helpOf(f);
    const id = `f-${f.key}`;
    const v = values[f.key];
    const str = typeof v === "string" ? v : "";

    if (f.type === "info") {
      return (
        <div key={f.key} id={id} className="scroll-mt-24 rounded-2xl bg-[#faf8f3] p-4">
          <p className="text-[14px] font-bold">{text}</p>
          {help && <p className="mt-2 whitespace-pre-line text-[13px] leading-relaxed text-[#5b5a50]">{help}</p>}
        </div>
      );
    }

    if (f.type === "signature") {
      return (
        <Label key={f.key} id={id} text={text} help={help} required={f.required}>
          <SignaturePad
            value={str}
            onChange={(x) => setVal(f.key, x)}
            clearText={L("Стереть и нарисовать заново", "Löschen und neu unterschreiben")}
            hint={L("Распишитесь здесь пальцем", "Hier mit dem Finger unterschreiben")}
          />
        </Label>
      );
    }

    if (f.type === "checkbox") {
      return (
        <div key={f.key} id={id} className="scroll-mt-24">
          <Check2 on={v === true} onChange={(x) => setVal(f.key, x)}>
            {text}
            {f.required && <span className="text-[#c2410c]"> *</span>}
          </Check2>
        </div>
      );
    }

    let control: ReactNode;

    if (f.key === "birth_date") {
      control = (
        <div className="grid grid-cols-[1fr_1fr_1.4fr] gap-2">
          <input className={inputCls + " text-center"} inputMode="numeric" maxLength={2} placeholder={L("ДД", "TT")} value={String(values.__bd ?? "")} onChange={(e) => setVal("__bd", e.target.value.replace(/\D/g, ""))} />
          <input className={inputCls + " text-center"} inputMode="numeric" maxLength={2} placeholder={L("ММ", "MM")} value={String(values.__bm ?? "")} onChange={(e) => setVal("__bm", e.target.value.replace(/\D/g, ""))} />
          <input className={inputCls + " text-center"} inputMode="numeric" maxLength={4} placeholder={L("ГГГГ", "JJJJ")} value={String(values.__by ?? "")} onChange={(e) => setVal("__by", e.target.value.replace(/\D/g, ""))} />
        </div>
      );
    } else if (f.type === "textarea") {
      control = <textarea rows={3} className={inputCls} value={str} onChange={(e) => setVal(f.key, e.target.value)} />;
    } else if (f.type === "choice" || f.type === "multi" || f.type === "yesno") {
      const options =
        f.type === "yesno"
          ? [
              { value: "yes", label: L("Да", "Ja") },
              { value: "no", label: L("Нет", "Nein") },
            ]
          : (f.options ?? []).map((o) => ({ value: o.value, label: lang === "ru" ? o.ru : o.de }));
      const current = Array.isArray(v) ? v : str ? [str] : [];
      control = (
        <Chips
          value={current}
          options={options}
          onChange={(x) => {
            if (f.type === "multi") setVal(f.key, current.includes(x) ? current.filter((y) => y !== x) : [...current, x]);
            else setVal(f.key, current.includes(x) && !f.required ? "" : x);
          }}
        />
      );
    } else {
      const type = f.type === "date" ? "date" : "text";
      control = (
        <input
          className={inputCls}
          type={type}
          inputMode={f.type === "phone" ? "tel" : f.type === "email" ? "email" : f.type === "number" ? "decimal" : undefined}
          autoComplete={
            f.key === "first_name" ? "given-name" : f.key === "last_name" ? "family-name" : f.key === "city" ? "address-level2" : f.type === "email" ? "email" : undefined
          }
          placeholder={f.type === "phone" ? "+49" : undefined}
          value={str}
          onChange={(e) => setVal(f.key, e.target.value)}
        />
      );
    }

    return (
      <Label key={f.key} id={id} text={text} help={help} required={f.required}>
        {control}
      </Label>
    );
  }

  const docsCard =
    info && info.documents.length > 0 ? (
      <Card key="docs" title={L("Документы", "Dokumente")}>
        {info.documents.map((d) => (
          <div key={d.id} className="rounded-2xl bg-[#faf8f3] p-3.5">
            <p className="text-[15px] font-bold">
              {d.title}
              {d.needs_upload && d.required && <span className="text-[#c2410c]"> *</span>}
            </p>
            {d.description && <p className="mt-1 text-[13px] leading-snug text-[#5b5a50]">{d.description}</p>}
            {d.url && (
              <a href={d.url} className="mt-2.5 inline-flex h-10 items-center gap-2 rounded-full bg-white px-4 text-[13px] font-bold ring-1 ring-[#e2dcc8]">
                <Download size={15} />
                {L("Скачать", "Herunterladen")}
              </a>
            )}
            {d.needs_upload && (
              <label className="mt-2.5 flex h-11 cursor-pointer items-center gap-2 rounded-2xl bg-white px-4 text-[14px] font-semibold ring-1 ring-[#e2dcc8]">
                <FileUp size={16} className="shrink-0 text-[#9a6b00]" />
                <span className="min-w-0 flex-1 truncate">{files[d.id]?.name ?? L("Загрузить заполненный документ", "Ausgefülltes Dokument hochladen")}</span>
                <input type="file" accept=".pdf,.png,.jpg,.jpeg,.heic,.doc,.docx" className="hidden" onChange={(e) => pickFile(d.id, e.target.files?.[0] ?? null)} />
              </label>
            )}
          </div>
        ))}
      </Card>
    ) : null;

  const sectionCards: ReactNode[] = [];
  for (const section of SECTIONS) {
    if (section.id === "consent" && docsCard) sectionCards.push(docsCard);
    const list = fields.filter((f) => f.section === section.id);
    if (list.length === 0) continue;
    sectionCards.push(
      <Card key={section.id} title={lang === "ru" ? section.ru : section.de}>
        {list.map(renderField)}
      </Card>,
    );
  }
  if (!SECTIONS.some((s) => s.id === "consent") && docsCard) sectionCards.push(docsCard);

  return (
    <div className="fixed inset-0 z-[60] overflow-y-auto overflow-x-hidden bg-[#faf8f3] text-[#1b2431] [overflow-wrap:anywhere]">
      <div className="mx-auto w-full max-w-[520px] pb-16">
        {/* шапка */}
        <div className="relative overflow-hidden bg-[#1b2431] px-5 pb-14 pt-5 text-white">
          <span className="absolute -right-10 -top-10 h-44 w-44 rounded-full bg-[#ffc93c]/20" />
          <div className="relative flex justify-end">
            <div className="flex rounded-full bg-white/15 p-1">
              {(["de", "ru"] as Lang[]).map((x) => (
                <button
                  key={x}
                  type="button"
                  onClick={() => changeLang(x)}
                  className={`min-h-9 rounded-full px-3.5 text-xs font-bold transition ${lang === x ? "bg-white text-[#1b2431]" : "text-white/90"}`}
                >
                  {x.toUpperCase()}
                </button>
              ))}
            </div>
          </div>
          {camp && (
            <div className="relative mt-5">
              <span className="inline-flex rounded-2xl bg-[#faf8f3] px-4 py-3">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src="/tcamp-logo.png" alt="T-Camp" className="h-14 w-auto" />
              </span>
              <h1 className="mt-3 text-[28px] font-extrabold leading-[1.1] tracking-[-0.03em]">{camp.title}</h1>
              {camp.theme && <p className="mt-1 text-[15px] text-[#ffc93c]">{camp.theme}</p>}
              {dates && (
                <p className="mt-3 flex items-center gap-2 text-[14px] text-white/80">
                  <CalendarDays size={15} />
                  {dates}
                </p>
              )}
              {camp.location && (
                <p className="mt-1 flex items-center gap-2 text-[14px] text-white/80">
                  <MapPin size={15} />
                  {camp.location}
                </p>
              )}
            </div>
          )}
        </div>

        <div className="relative z-10 -mt-8 space-y-3.5 px-4">
          {state === "loading" && (
            <div className="flex justify-center rounded-[24px] bg-white p-10">
              <Loader2 className="animate-spin text-[#8a8678]" />
            </div>
          )}
          {state === "missing" && (
            <div className="rounded-[24px] bg-white p-6 text-center text-[15px]">{L("Эта страница не найдена.", "Diese Seite wurde nicht gefunden.")}</div>
          )}
          {state === "error" && (
            <div className="rounded-[24px] bg-white p-6 text-center text-[15px]">
              {L("Не удалось загрузить. Проверь интернет и попробуй ещё раз.", "Laden fehlgeschlagen. Bitte Internet prüfen und noch einmal versuchen.")}
            </div>
          )}

          {state === "ready" && info && !info.open && !done && (
            <div className="rounded-[24px] bg-white p-6 text-center">
              <p className="text-[17px] font-extrabold">{L("Приём заявок закрыт", "Die Anmeldung ist geschlossen")}</p>
              <p className="mt-1.5 text-[14px] text-[#5b5a50]">
                {L("Сейчас регистрация недоступна. Спроси у служителей.", "Die Anmeldung ist gerade nicht möglich. Frag bitte die Mitarbeiter.")}
              </p>
            </div>
          )}

          {done && (
            <div className="rounded-[24px] bg-white p-6 text-center">
              <CheckCircle2 size={44} className="mx-auto text-emerald-600" />
              <p className="mt-3 text-[20px] font-extrabold">
                {done === "waitlist" ? L("Ты в листе ожидания", "Du stehst auf der Warteliste") : L("Заявка отправлена", "Anmeldung gesendet")}
              </p>
              <p className="mt-1.5 text-[14px] leading-snug text-[#5b5a50]">
                {done === "waitlist"
                  ? L("Все места заняты. Если место освободится, мы свяжемся с твоими родителями.", "Alle Plätze sind vergeben. Wenn ein Platz frei wird, melden wir uns bei deinen Eltern.")
                  : L("Спасибо! Мы свяжемся с твоими родителями и подтвердим участие.", "Danke! Wir melden uns bei deinen Eltern und bestätigen die Teilnahme.")}
              </p>
              {error && <p className="mt-3 rounded-2xl bg-[#fff4d1] px-4 py-3 text-[13px] font-semibold text-[#9a6b00]">{error}</p>}
            </div>
          )}

          {state === "ready" && info && info.open && !done && (
            <>
              {(intro || camp?.price != null || camp?.deadline) && (
                <section className="rounded-[24px] border border-[#ece6d3] bg-white p-5">
                  {intro && <p className="whitespace-pre-line text-[14px] leading-[1.55] text-[#5b5a50]">{intro}</p>}
                  <div className="mt-3 flex flex-wrap gap-2">
                    {camp?.price != null && (
                      <span className="rounded-full bg-[#fff4d1] px-3 py-1.5 text-[13px] font-bold text-[#9a6b00]">
                        {L("Стоимость", "Preis")}: {camp.price} €
                      </span>
                    )}
                    {camp?.deadline && (
                      <span className="rounded-full bg-[#f1ecdc] px-3 py-1.5 text-[13px] font-bold text-[#5b5a50]">
                        {L("Запись до", "Anmeldung bis")} {fmtDate(camp.deadline, lang, { day: "numeric", month: "long" })}
                      </span>
                    )}
                  </div>
                </section>
              )}

              <div className="rounded-[18px] bg-[#fff4d1] px-4 py-3 text-[13px] font-semibold leading-snug text-[#7a5600]">
                {L(
                  "Важно: все ответы нужно писать по-немецки или латинскими буквами (имена, адрес, лекарства и т.д.). Ответы кириллицей отправить нельзя.",
                  "Wichtig: Bitte alle Angaben auf Deutsch bzw. mit lateinischen Buchstaben ausfüllen (Namen, Adresse, Medikamente usw.).",
                )}
              </div>

              {/* ловушка для ботов: людям не видна */}
              <input
                tabIndex={-1}
                autoComplete="off"
                aria-hidden="true"
                value={website}
                onChange={(e) => setWebsite(e.target.value)}
                className="absolute -left-[9999px] h-0 w-0 opacity-0"
              />

              <div className="flex items-center justify-between gap-3 rounded-2xl bg-[#f1ecdc] px-4 py-2.5 text-[12px] leading-snug text-[#5b5a50]">
                <span>
                  {restored
                    ? L("Мы вернули твои ответы. Можно продолжить с того места.", "Wir haben deine Antworten wiederhergestellt. Du kannst weitermachen.")
                    : L("Ответы сохраняются на этом устройстве. Можно закрыть страницу и вернуться.", "Deine Antworten werden auf diesem Gerät gespeichert. Du kannst die Seite schließen und später weitermachen.")}
                </span>
                {Object.keys(values).length > 0 || Object.keys(files).length > 0 ? (
                  <button type="button" onClick={clearDraft} className="shrink-0 font-bold underline">
                    {L("Очистить", "Leeren")}
                  </button>
                ) : null}
              </div>

              {sectionCards}

              {error && (
                <div role="alert" className="rounded-2xl bg-red-50 px-4 py-3 text-[14px] font-semibold text-red-700">
                  {error}
                </div>
              )}

              <button
                type="button"
                onClick={submit}
                disabled={busy}
                className="flex h-[58px] w-full items-center justify-center gap-2 rounded-full bg-[#ffc93c] text-[17px] font-extrabold text-[#1b2431] shadow-[0_8px_22px_rgba(27,36,49,0.15)] transition active:scale-[0.985] disabled:opacity-60"
              >
                {busy && <Loader2 size={18} className="animate-spin" />}
                {busy ? L("Отправляем...", "Wird gesendet...") : L("Отправить заявку", "Anmeldung absenden")}
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}