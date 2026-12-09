import { NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabaseAdmin";
import { BUCKET, randomId, safeExt } from "@/lib/campsServer";
import { REG_FIELDS, isEmailLike, isPhoneLike, resolveForm, type AnswerValue, type FormField, type StoredAnswer } from "@/lib/campReg";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/* ответы пишутся по-немецки: кириллицу не принимаем */
const CYRILLIC = /[\u0400-\u04FF]/;

const clean = (v: unknown, max: number) => String(v ?? "").replace(/[ \t]+/g, " ").trim().slice(0, max);

/* Публичная информация о лагере и документах для формы регистрации */
export async function GET(req: Request) {
  const slug = new URL(req.url).searchParams.get("slug") ?? "";
  if (!slug) return NextResponse.json({ error: "not_found" }, { status: 404 });
  const sb = getSupabaseAdmin();
  const { data: camp } = await sb
    .from("camps")
    .select("id, title, theme, start_date, end_date, location, price, reg_open, reg_deadline, reg_intro_ru, reg_intro_de, reg_form")
    .eq("reg_slug", slug)
    .maybeSingle();
  if (!camp) return NextResponse.json({ error: "not_found" }, { status: 404 });

  const { data: docs } = await sb
    .from("camp_documents")
    .select("id, title, description, template_path, template_name, needs_upload, required")
    .eq("camp_id", camp.id)
    .order("sort")
    .order("id");

  const documents = await Promise.all(
    (docs ?? []).map(async (d) => {
      let url: string | null = null;
      if (d.template_path) {
        const s = await sb.storage.from(BUCKET).createSignedUrl(d.template_path as string, 3600, {
          download: (d.template_name as string) || true,
        });
        url = s.data?.signedUrl ?? null;
      }
      return {
        id: d.id,
        title: d.title,
        description: d.description,
        url,
        file_name: d.template_name,
        needs_upload: d.needs_upload,
        required: d.required,
      };
    }),
  );

  const closedByDate = camp.reg_deadline && camp.reg_deadline < new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Berlin" });
  return NextResponse.json({
    camp: {
      title: camp.title,
      theme: camp.theme,
      start_date: camp.start_date,
      end_date: camp.end_date,
      location: camp.location,
      price: camp.price,
      intro_ru: camp.reg_intro_ru,
      intro_de: camp.reg_intro_de,
      deadline: camp.reg_deadline,
    },
    open: Boolean(camp.reg_open) && !closedByDate,
    form: resolveForm(camp.reg_form),
    documents,
  });
}

/* Отправка заявки. Файлы загружаются отдельно по одноразовым ссылкам, которые отдаёт этот ответ */
export async function POST(req: Request) {
  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) return NextResponse.json({ error: "bad" }, { status: 400 });

  // ловушка для ботов и слишком быстрые отправки
  if (clean(body.website, 50)) return NextResponse.json({ ok: true });
  if (Number(body.elapsed) < 4) return NextResponse.json({ error: "fast" }, { status: 429 });

  const sb = getSupabaseAdmin();
  const { data: camp } = await sb
    .from("camps")
    .select("id, max_participants, reg_open, reg_deadline, reg_form")
    .eq("reg_slug", clean(body.slug, 40))
    .maybeSingle();
  if (!camp) return NextResponse.json({ error: "not_found" }, { status: 404 });
  const today = new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Berlin" });
  if (!camp.reg_open || (camp.reg_deadline && camp.reg_deadline < today))
    return NextResponse.json({ error: "closed" }, { status: 403 });

  const form = resolveForm(camp.reg_form).filter((f) => f.enabled);
  const values = (body.values && typeof body.values === "object" ? body.values : {}) as Record<string, unknown>;

  const fail = (key: string, error: string) => NextResponse.json({ error, key }, { status: 400 });

  /* проверяем каждое включённое поле по настройкам формы */
  const parsed = new Map<string, AnswerValue | null>();
  for (const field of form) {
    const checked = checkField(field, values[field.key]);
    if (checked.error) return fail(field.key, checked.error);
    parsed.set(field.key, checked.value);
  }

  const first = String(parsed.get("first_name") ?? "");
  const last = String(parsed.get("last_name") ?? "");
  if (!first || !last) return fail("first_name", "name");

  // документы, которые нужно загрузить
  const { data: docs } = await sb
    .from("camp_documents")
    .select("id, required, needs_upload")
    .eq("camp_id", camp.id);
  const wanted = (Array.isArray(body.files) ? body.files : []) as { document_id?: number; name?: string }[];
  const byDoc = new Map<number, { document_id: number; name: string }>();
  for (const f of wanted.slice(0, 12)) {
    const id = Number(f.document_id);
    if (docs?.some((d) => d.id === id)) byDoc.set(id, { document_id: id, name: clean(f.name, 120) || "file" });
  }
  const missing = (docs ?? []).filter((d) => d.needs_upload && d.required && !byDoc.has(d.id as number));
  if (missing.length > 0) return NextResponse.json({ error: "files" }, { status: 400 });

  // места
  let status = "new";
  if (camp.max_participants) {
    const { count } = await sb
      .from("camp_registrations")
      .select("id", { count: "exact", head: true })
      .eq("camp_id", camp.id)
      .in("status", ["new", "confirmed"]);
    if ((count ?? 0) >= camp.max_participants) status = "waitlist";
  }

  const row: Record<string, unknown> = { camp_id: camp.id, status, lang: body.lang === "ru" ? "ru" : "de" };
  for (const key of REG_FIELDS) {
    const v = parsed.get(key);
    if (key === "photo_consent" || key === "rules_accepted") row[key] = v === true;
    else row[key] = v === undefined || v === null || v === "" ? null : v;
  }
  row.first_name = first;
  row.last_name = last;

  /* ответы на добавленные организатором вопросы */
  const answers: Record<string, StoredAnswer> = {};
  for (const field of form) {
    if (field.type === "info") continue;
    if (field.builtin && (REG_FIELDS as readonly string[]).includes(field.key)) continue;
    const v = parsed.get(field.key);
    const isEmpty = v === undefined || v === null || v === "" || (Array.isArray(v) && v.length === 0);
    // галочки сохраняем и когда они не стоят: служителю важно видеть «нет»
    if (isEmpty && field.type !== "checkbox") continue;
    answers[field.key] = { l: field.label, v: isEmpty ? false : (v as AnswerValue) };
  }
  if (answers.signature) answers.signed_at = { l: { ru: "Дата подписи", de: "Datum der Unterschrift" }, v: today };
  row.answers = answers;

  const { data: reg, error } = await sb.from("camp_registrations").insert(row).select("id").single();
  if (error || !reg) return NextResponse.json({ error: "db" }, { status: 500 });

  const uploads: { document_id: number; path: string; token: string }[] = [];
  for (const f of byDoc.values()) {
    const path = `reg/${camp.id}/${reg.id}/${f.document_id}-${randomId()}.${safeExt(f.name)}`;
    const signed = await sb.storage.from(BUCKET).createSignedUploadUrl(path);
    if (signed.error || !signed.data) continue;
    await sb.from("camp_registration_files").insert({
      registration_id: reg.id,
      document_id: f.document_id,
      file_path: path,
      file_name: f.name,
    });
    uploads.push({ document_id: f.document_id, path, token: signed.data.token });
  }
  return NextResponse.json({ ok: true, status, uploads });
}

/* Проверка одного поля формы. Возвращает очищенное значение или код ошибки. */
function checkField(field: FormField, raw: unknown): { value: AnswerValue | null; error?: string } {
  const empty = raw === undefined || raw === null || raw === "" || raw === false || (Array.isArray(raw) && raw.length === 0);
  const maxLen = field.type === "textarea" ? 600 : 160;

  if (field.type === "info") return { value: null };
  if (field.type === "signature") {
    const v = typeof raw === "string" ? raw : "";
    if (!v) return { value: null, error: field.required ? "required" : undefined };
    if (!/^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(v) || v.length > 250_000) return { value: null, error: "signature" };
    return { value: v };
  }

  if (field.type === "checkbox") {
    const on = raw === true;
    if (field.required && !on) return { value: null, error: "required" };
    return { value: on };
  }

  if (empty) return { value: null, error: field.required ? "required" : undefined };

  switch (field.type) {
    case "text":
    case "textarea": {
      const v = clean(raw, maxLen);
      if (CYRILLIC.test(v)) return { value: null, error: "german" };
      return v ? { value: v } : { value: null, error: field.required ? "required" : undefined };
    }
    case "phone": {
      const v = clean(raw, 30);
      return isPhoneLike(v) ? { value: v } : { value: null, error: "phone" };
    }
    case "email": {
      const v = clean(raw, 120);
      return isEmailLike(v) ? { value: v } : { value: null, error: "email" };
    }
    case "date": {
      const v = clean(raw, 10);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) return { value: null, error: "date" };
      const d = new Date(`${v}T12:00:00Z`);
      return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v ? { value: v } : { value: null, error: "date" };
    }
    case "number": {
      const v = clean(raw, 20).replace(",", ".");
      return v !== "" && Number.isFinite(Number(v)) ? { value: v } : { value: null, error: "number" };
    }
    case "yesno":
      return raw === "yes" || raw === "no" ? { value: String(raw) } : { value: null, error: "required" };
    case "choice": {
      const v = clean(raw, 60);
      return field.options?.some((o) => o.value === v) ? { value: v } : { value: null, error: "required" };
    }
    case "multi": {
      const list = (Array.isArray(raw) ? raw : []).map((x) => clean(x, 60)).filter((x) => field.options?.some((o) => o.value === x));
      const uniq = Array.from(new Set(list));
      return uniq.length > 0 ? { value: uniq } : { value: null, error: field.required ? "required" : undefined };
    }
    default:
      return { value: null };
  }
}