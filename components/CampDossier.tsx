"use client";

import { AlertTriangle } from "lucide-react";

import { REG_FIELDS, REG_STATUS, SECTIONS, ageOn, answerText, type FormField, type RegStatus, type StoredAnswer } from "@/lib/campReg";

/* Досье подростка: все данные заявки в одном виде на экране и одним PDF.
   PDF делается через печать браузера: в окне печати выбираем «Сохранить как PDF». */

export type DossierReg = {
  id: number;
  first_name: string;
  last_name: string;
  status: RegStatus;
  birth_date: string | null;
  created_at: string;
  internal_note?: string | null;
  paid_amount?: number | null;
  answers?: Record<string, StoredAnswer> | null;
  [k: string]: unknown;
};

export type DossierSection = { id: string; title: string; warn?: boolean; rows: [string, string][] };
export type Dossier = { name: string; age: number | null; status: string; created: string; sections: DossierSection[]; signature: string | null; signedAt: string | null; files: string[]; staff: [string, string][] };

const NO = /^(нет|nein|no|-|–|keine|kein)\.?$/i;

function fmtDate(d: string, isRu: boolean) {
  return new Date(`${d}T12:00:00Z`).toLocaleDateString(isRu ? "ru-RU" : "de-DE", { timeZone: "UTC", day: "numeric", month: "long", year: "numeric" });
}

export function buildDossier(reg: DossierReg, form: FormField[], isRu: boolean, campStart: string | null, files: string[] = []): Dossier {
  const t = (ru: string, de: string) => (isRu ? ru : de);
  const answers = reg.answers ?? {};
  const known = new Set<string>();
  const sections: DossierSection[] = [];

  for (const sec of SECTIONS) {
    const rows: [string, string][] = [];
    let warn = false;
    for (const f of form.filter((x) => x.section === sec.id)) {
      known.add(f.key);
      if (f.type === "info" || f.type === "signature") continue;
      const isCol = (REG_FIELDS as readonly string[]).includes(f.key);
      const raw = isCol ? (reg[f.key] as unknown) : answers[f.key]?.v;
      if (raw === undefined || raw === null || raw === "") {
        continue;
      }
      let text: string;
      if (f.key === "birth_date" && typeof raw === "string") text = fmtDate(raw, isRu);
      else if (f.key === "can_swim" && typeof raw === "string") text = ({ yes: t("Умеет плавать", "Kann schwimmen"), limited: t("Плавает неуверенно", "Schwimmt unsicher"), no: t("Не умеет плавать", "Kann nicht schwimmen") } as Record<string, string>)[raw] ?? raw;
      else if (typeof raw === "boolean") text = raw ? t("Да", "Ja") : t("Нет", "Nein");
      else if (f.key === "gender") text = raw === "m" ? t("Парень", "Junge") : raw === "f" ? t("Девушка", "Mädchen") : String(raw);
      else if (f.type === "date" && typeof raw === "string" && /^\d{4}-\d{2}-\d{2}$/.test(raw)) text = fmtDate(raw, isRu);
      else text = answerText(raw as string | string[], f, isRu);
      rows.push([isRu ? f.label.ru : f.label.de, text]);
      if (sec.id === "health" && ["allergies", "chronic", "medications", "health_notes"].includes(f.key) && typeof raw === "string" && !NO.test(raw.trim())) warn = true;
    }
    if (rows.length > 0) sections.push({ id: sec.id, title: isRu ? sec.ru : sec.de, warn, rows });
  }

  /* ответы на вопросы, которых уже нет в форме */
  const rest: [string, string][] = [];
  for (const [key, a] of Object.entries(answers)) {
    if (known.has(key) || key === "signature" || key === "signed_at") continue;
    rest.push([isRu ? a.l.ru : a.l.de, typeof a.v === "boolean" ? (a.v ? t("Да", "Ja") : t("Нет", "Nein")) : Array.isArray(a.v) ? a.v.join(", ") : String(a.v)]);
  }
  if (rest.length > 0) sections.push({ id: "other", title: t("Другие ответы", "Weitere Antworten"), rows: rest });

  const sig = answers.signature?.v;
  const signedAt = answers.signed_at?.v;
  const age = ageOn(reg.birth_date, campStart);
  const staff: [string, string][] = [];
  if (reg.paid_amount != null) staff.push([t("Оплачено", "Bezahlt"), `${reg.paid_amount} €`]);
  if (reg.internal_note) staff.push([t("Заметка служителей", "Interne Notiz"), String(reg.internal_note)]);

  return {
    name: `${reg.first_name} ${reg.last_name}`,
    age,
    status: isRu ? REG_STATUS[reg.status].ru : REG_STATUS[reg.status].de,
    created: new Date(reg.created_at).toLocaleString(isRu ? "ru-RU" : "de-DE", { dateStyle: "medium", timeStyle: "short" }),
    sections,
    signature: typeof sig === "string" && sig.startsWith("data:image/png") ? sig : null,
    signedAt: typeof signedAt === "string" ? fmtDate(signedAt, isRu) : null,
    files,
    staff,
  };
}

/* ---------- на экране ---------- */
export function DossierView({ d, isRu }: { d: Dossier; isRu: boolean }) {
  const t = (ru: string, de: string) => (isRu ? ru : de);
  return (
    <div className="space-y-3">
      <div className="rounded-[20px] bg-[#1b2431] p-4 text-white">
        <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#ffc93c]">{t("Досье", "Dossier")}</p>
        <p className="mt-1 text-[20px] font-extrabold leading-tight">{d.name}</p>
        <p className="mt-1 text-[13px] text-white/70">
          {[d.age !== null ? `${d.age} ${t("лет", "J.")}` : null, d.status, t("подана", "eingegangen") + " " + d.created].filter(Boolean).join(" · ")}
        </p>
      </div>
      {d.sections.map((s) => (
        <div key={s.id} className={"rounded-[18px] border p-4 " + (s.warn ? "border-[#f5c9a8] bg-[#fff8f1]" : "border-[#ece6d3] bg-white")}>
          <h4 className={"flex items-center gap-1.5 text-[13px] font-bold " + (s.warn ? "text-[#c2410c]" : "text-[#8a8678]")}>
            {s.warn && <AlertTriangle size={14} />}
            {s.title}
          </h4>
          <dl className="mt-2 space-y-2.5">
            {s.rows.map(([k, v]) => (
              <div key={k} className="text-[14px]">
                <dt className="text-[12px] leading-snug text-[#8a8678]">{k}</dt>
                <dd className="whitespace-pre-line break-words font-medium">{v}</dd>
              </div>
            ))}
          </dl>
        </div>
      ))}
      {d.signature && (
        <div className="rounded-[18px] border border-[#ece6d3] bg-white p-4">
          <h4 className="text-[13px] font-bold text-[#8a8678]">{t("Подпись родителя", "Unterschrift der Eltern")}</h4>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={d.signature} alt="" className="mt-2 h-24 w-full max-w-[320px] object-contain" />
          {d.signedAt && <p className="text-[12px] text-[#8a8678]">{t("Дата", "Datum")}: {d.signedAt}</p>}
        </div>
      )}
    </div>
  );
}

/* ---------- PDF (через печать) ---------- */
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export function dossierHtml(list: Dossier[], isRu: boolean, title: string): string {
  const t = (ru: string, de: string) => (isRu ? ru : de);
  const pages = list
    .map(
      (d) => `<section class="page">
<header><div class="k">${t("Досье подростка", "Teen-Dossier")}</div><h1>${esc(d.name)}</h1>
<div class="m">${esc([d.age !== null ? `${d.age} ${t("лет", "J.")}` : "", d.status, t("подана", "eingegangen") + " " + d.created].filter(Boolean).join(" · "))}</div></header>
${d.sections
  .map(
    (s) => `<div class="sec${s.warn ? " warn" : ""}"><h2>${esc(s.title)}</h2><table>${s.rows.map(([k, v]) => `<tr><th>${esc(k)}</th><td>${esc(v).replace(/\n/g, "<br>")}</td></tr>`).join("")}</table></div>`,
  )
  .join("")}
${d.files.length ? `<div class="sec"><h2>${t("Загруженные документы", "Hochgeladene Dokumente")}</h2><table>${d.files.map((f) => `<tr><td colspan="2">${esc(f)}</td></tr>`).join("")}</table></div>` : ""}
${d.staff.length ? `<div class="sec"><h2>${t("Для служителей", "Intern")}</h2><table>${d.staff.map(([k, v]) => `<tr><th>${esc(k)}</th><td>${esc(v)}</td></tr>`).join("")}</table></div>` : ""}
${d.signature ? `<div class="sig"><h2>${t("Подпись родителя", "Unterschrift der Eltern")}</h2><img src="${d.signature}" alt=""><div class="m">${d.signedAt ? t("Дата", "Datum") + ": " + esc(d.signedAt) : ""}</div></div>` : ""}
</section>`,
    )
    .join("");
  return `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)}</title>
<style>
*{box-sizing:border-box}body{font-family:-apple-system,Segoe UI,Roboto,Arial,sans-serif;color:#1b2431;margin:0;padding:16px;font-size:12.5px;line-height:1.4}
.page{max-width:720px;margin:0 auto 32px;page-break-after:always}.page:last-child{page-break-after:auto}
header{border-bottom:3px solid #ffc93c;padding-bottom:8px;margin-bottom:10px}.k{font-size:10px;letter-spacing:.16em;text-transform:uppercase;color:#9a6b00;font-weight:700}
h1{margin:2px 0;font-size:22px}.m{color:#6b6a60;font-size:11.5px}
.sec{margin:0 0 9px;border:1px solid #e6e0cd;border-radius:8px;padding:8px 10px;break-inside:avoid}.sec.warn{border-color:#e8a977;background:#fff8f1}
h2{margin:0 0 5px;font-size:11px;letter-spacing:.08em;text-transform:uppercase;color:#6b6a60}.warn h2{color:#c2410c}
table{width:100%;border-collapse:collapse}th{width:42%;text-align:left;vertical-align:top;font-weight:500;color:#6b6a60;padding:2px 10px 2px 0}td{font-weight:600;padding:2px 0;word-break:break-word}
.sig{margin-top:10px;break-inside:avoid}.sig img{display:block;height:80px;max-width:300px;object-fit:contain;border-bottom:1px solid #1b2431}
@media print{body{padding:0}@page{margin:14mm}}
.bar{position:sticky;top:0;background:#1b2431;color:#fff;padding:10px 14px;margin:-16px -16px 16px;display:flex;gap:10px;align-items:center;justify-content:space-between;font-size:13px}
.bar button{background:#ffc93c;border:0;border-radius:999px;padding:9px 16px;font-weight:700;font-size:13px}@media print{.bar{display:none}}
</style></head><body>
<div class="bar"><span>${t("Нажми «Печать» и выбери «Сохранить как PDF»", "„Drucken“ wählen und „Als PDF sichern“")}</span><button onclick="window.print()">${t("Печать / PDF", "Drucken / PDF")}</button></div>
${pages}</body></html>`;
}

export function openDossierPdf(list: Dossier[], isRu: boolean, title: string) {
  const w = window.open("", "_blank");
  if (!w) {
    alert(isRu ? "Браузер заблокировал окно. Разреши всплывающие окна для сайта." : "Der Browser hat das Fenster blockiert. Bitte Pop-ups erlauben.");
    return;
  }
  w.document.open();
  w.document.write(dossierHtml(list, isRu, title));
  w.document.close();
}