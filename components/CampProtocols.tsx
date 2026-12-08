"use client";

import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { CalendarDays, Check, ChevronDown, Copy, FileText, Loader2, Pencil, Plus, Search, Trash2, X } from "lucide-react";

import { supabase } from "@/lib/supabase";

type Protocol = {
  id: number;
  camp_id: number;
  meeting_date: string;
  title: string;
  responsible: string | null;
  attendees: string[];
  topics: string | null;
  decisions: string | null;
  actions: string | null;
  next_meeting: string | null;
  created_by: string | null;
};

type Draft = {
  id?: number;
  meeting_date: string;
  title: string;
  responsible: string;
  attendees: string[];
  topics: string;
  decisions: string;
  actions: string;
  next_meeting: string;
};

const inputCls =
  "w-full rounded-[12px] border border-[#e2dcc8] bg-white px-3 py-2.5 text-[14px] outline-none focus:border-[#1b2431]";
const labelCls = "mb-1 block text-[10px] font-bold uppercase tracking-[0.14em] text-[#9a9585]";

const today = () => new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Berlin" });

function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-[#1b2431]/40 sm:items-center" onClick={onClose}>
      <div
        className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-t-[26px] bg-[#faf8f3] p-5 pb-8 sm:rounded-[26px]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between gap-3">
          <h2 className="text-[18px] font-extrabold tracking-[-0.01em]">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="flex h-9 w-9 items-center justify-center rounded-full bg-white ring-1 ring-[#ece6d3]"
          >
            <X size={18} />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

export default function CampProtocols({
  campId,
  canManage,
  isRu,
}: {
  campId: number;
  canManage: boolean;
  isRu: boolean;
}) {
  const t = (ru: string, de: string) => (isRu ? ru : de);
  const locale = isRu ? "ru-RU" : "de-DE";

  const [rows, setRows] = useState<Protocol[]>([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [people, setPeople] = useState<string[]>([]);
  const [me, setMe] = useState<string | null>(null);
  const [open, setOpen] = useState<number | null>(null);
  const [search, setSearch] = useState("");
  const [draft, setDraft] = useState<Draft | null>(null);
  const [saving, setSaving] = useState(false);
  const [copied, setCopied] = useState<number | null>(null);

  const load = useCallback(async () => {
    const [{ data, error }, teamR, membersR, userR] = await Promise.all([
      supabase
        .from("camp_protocols")
        .select("*")
        .eq("camp_id", campId)
        .order("meeting_date", { ascending: false })
        .order("id", { ascending: false }),
      supabase.from("camp_team").select("member_id, guest_name").eq("camp_id", campId),
      supabase.from("team_members").select("id, first_name, last_name"),
      supabase.auth.getUser(),
    ]);

    if (error) {
      setFailed(true);
      setLoading(false);
      return;
    }

    setFailed(false);
    setRows((data ?? []) as Protocol[]);
    setMe(userR.data.user?.id ?? null);

    const names = new Map<number, string>();
    for (const m of membersR.data ?? []) {
      names.set(Number(m.id), `${m.first_name ?? ""} ${m.last_name ?? ""}`.trim());
    }

    const list = (teamR.data ?? [])
      .map((row) =>
        row.member_id != null ? names.get(Number(row.member_id)) : ((row.guest_name as string | null) ?? undefined),
      )
      .filter((n): n is string => Boolean(n));

    setPeople(Array.from(new Set(list)));
    setLoading(false);
  }, [campId]);

  useEffect(() => {
    setLoading(true);
    load();
  }, [load]);

  const shown = useMemo(() => {
    const q = search.trim().toLocaleLowerCase();
    if (!q) return rows;

    return rows.filter((r) =>
      `${r.title} ${r.responsible ?? ""} ${r.topics ?? ""} ${r.decisions ?? ""} ${r.actions ?? ""}`
        .toLocaleLowerCase()
        .includes(q),
    );
  }, [rows, search]);

  const fmtDate = (d: string, long = false) =>
    new Date(`${d}T12:00:00`).toLocaleDateString(
      locale,
      long ? { weekday: "long", day: "numeric", month: "long", year: "numeric" } : { day: "numeric", month: "short" },
    );

  function blank(): Draft {
    return {
      meeting_date: today(),
      title: "",
      responsible: "",
      attendees: [],
      topics: "",
      decisions: "",
      actions: "",
      next_meeting: "",
    };
  }

  /* новая встреча по образцу прошлой: то же название, ответственный и состав */
  function fromLast() {
    const last = rows[0];
    if (!last) return setDraft(blank());

    setDraft({
      ...blank(),
      title: last.title,
      responsible: last.responsible ?? "",
      attendees: last.attendees ?? [],
    });
  }

  function edit(row: Protocol) {
    setDraft({
      id: row.id,
      meeting_date: row.meeting_date,
      title: row.title,
      responsible: row.responsible ?? "",
      attendees: row.attendees ?? [],
      topics: row.topics ?? "",
      decisions: row.decisions ?? "",
      actions: row.actions ?? "",
      next_meeting: row.next_meeting ?? "",
    });
  }

  async function save() {
    if (!draft || !draft.title.trim() || !draft.meeting_date) return;

    setSaving(true);

    const payload = {
      camp_id: campId,
      meeting_date: draft.meeting_date,
      title: draft.title.trim(),
      responsible: draft.responsible.trim() || null,
      attendees: draft.attendees,
      topics: draft.topics.trim() || null,
      decisions: draft.decisions.trim() || null,
      actions: draft.actions.trim() || null,
      next_meeting: draft.next_meeting || null,
      updated_at: new Date().toISOString(),
    };

    const { error } = draft.id
      ? await supabase.from("camp_protocols").update(payload).eq("id", draft.id)
      : await supabase.from("camp_protocols").insert(payload);

    setSaving(false);

    if (error) {
      console.error("Protocol save error:", error);
      window.alert(t("Не удалось сохранить протокол.", "Protokoll konnte nicht gespeichert werden."));
      return;
    }

    setDraft(null);
    await load();
  }

  async function remove(row: Protocol) {
    if (!window.confirm(t(`Удалить протокол «${row.title}»?`, `Protokoll „${row.title}“ löschen?`))) return;

    setRows((cur) => cur.filter((r) => r.id !== row.id));
    const { error } = await supabase.from("camp_protocols").delete().eq("id", row.id);
    if (error) load();
  }

  function asText(row: Protocol) {
    const parts = [
      `${row.title}`,
      fmtDate(row.meeting_date, true),
      row.responsible ? `${t("Ответственный", "Verantwortlich")}: ${row.responsible}` : "",
      row.attendees.length ? `${t("Были", "Anwesend")}: ${row.attendees.join(", ")}` : "",
      row.topics ? `\n${t("Обсуждали", "Besprochen")}:\n${row.topics}` : "",
      row.decisions ? `\n${t("К чему пришли", "Beschlüsse")}:\n${row.decisions}` : "",
      row.actions ? `\n${t("Кто что делает", "Aufgaben")}:\n${row.actions}` : "",
      row.next_meeting ? `\n${t("Следующая встреча", "Nächstes Treffen")}: ${fmtDate(row.next_meeting, true)}` : "",
    ];

    return parts.filter(Boolean).join("\n");
  }

  async function copyText(row: Protocol) {
    try {
      await navigator.clipboard.writeText(asText(row));
      setCopied(row.id);
      window.setTimeout(() => setCopied(null), 2000);
    } catch {
      /* без буфера обмена ничего не делаем */
    }
  }

  function toggleAttendee(name: string) {
    if (!draft) return;

    setDraft({
      ...draft,
      attendees: draft.attendees.includes(name)
        ? draft.attendees.filter((n) => n !== name)
        : [...draft.attendees, name],
    });
  }

  const lastDecisions = !draft?.id ? rows[0]?.actions : null;

  const Block = ({ title, text }: { title: string; text: string | null }) =>
    text ? (
      <div>
        <p className={labelCls}>{title}</p>
        <p className="whitespace-pre-wrap text-[14px] leading-6">{text}</p>
      </div>
    ) : null;

  return (
    <div className="mt-4 space-y-3">
      <div className="flex gap-2">
        <div className="relative min-w-0 flex-1">
          <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#9a9585]" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t("Найти в протоколах...", "In Protokollen suchen...")}
            className={`${inputCls} h-11 pl-9`}
          />
        </div>
        <button
          type="button"
          onClick={() => setDraft(blank())}
          className="flex h-11 shrink-0 items-center gap-1.5 rounded-[12px] bg-[#1b2431] px-4 text-[13px] font-bold text-[#ffc93c]"
        >
          <Plus size={15} />
          {t("Протокол", "Protokoll")}
        </button>
      </div>

      {rows.length > 0 && (
        <button
          type="button"
          onClick={fromLast}
          className="flex h-10 w-full items-center justify-center gap-2 rounded-[12px] border border-[#e2dcc8] bg-white text-[13px] font-bold text-[#5b5a50]"
        >
          <Copy size={14} />
          {t("Новая встреча по образцу прошлой", "Neues Treffen nach Vorlage des letzten")}
        </button>
      )}

      {loading ? (
        <div className="flex justify-center py-10">
          <Loader2 size={20} className="animate-spin text-[#8a8678]" />
        </div>
      ) : failed ? (
        <div className="rounded-[20px] border border-[#ece6d3] bg-white p-6 text-center text-sm text-[#6f6a5c]">
          {t(
            "Не удалось загрузить протоколы. Выполните SQL для протоколов в Supabase.",
            "Protokolle konnten nicht geladen werden. Bitte das SQL für Protokolle ausführen.",
          )}
        </div>
      ) : shown.length === 0 ? (
        <div className="rounded-[20px] border border-dashed border-[#d9d3c1] bg-white px-5 py-10 text-center text-sm text-[#8a8678]">
          {rows.length === 0
            ? t(
                "Протоколов пока нет. Записывайте сюда, что обсудили и к чему пришли на планёрках.",
                "Noch keine Protokolle. Hier festhalten, was besprochen und beschlossen wurde.",
              )
            : t("Ничего не найдено", "Nichts gefunden")}
        </div>
      ) : (
        <ul className="space-y-2.5">
          {shown.map((row) => {
            const isOpen = open === row.id;
            const mine = row.created_by != null && row.created_by === me;

            return (
              <li key={row.id} className="overflow-hidden rounded-[20px] border border-[#ece6d3] bg-white">
                <button
                  type="button"
                  onClick={() => setOpen(isOpen ? null : row.id)}
                  className="flex w-full items-center gap-3 px-4 py-3.5 text-left"
                >
                  <span className="flex h-11 w-11 shrink-0 flex-col items-center justify-center rounded-[14px] bg-[#fff3cf] text-[#8a6400]">
                    <FileText size={17} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[14px] font-bold">{row.title}</span>
                    <span className="block truncate text-[12px] capitalize text-[#8a8678]">
                      {fmtDate(row.meeting_date, true)}
                      {row.responsible ? ` · ${row.responsible}` : ""}
                    </span>
                  </span>
                  <ChevronDown
                    size={16}
                    className={`shrink-0 text-[#9a9585] transition-transform ${isOpen ? "rotate-180" : ""}`}
                  />
                </button>

                {isOpen && (
                  <div className="space-y-3.5 border-t border-[#f0ebdc] px-4 py-4">
                    {row.attendees.length > 0 && (
                      <div>
                        <p className={labelCls}>{t("Были", "Anwesend")}</p>
                        <p className="text-[14px]">{row.attendees.join(", ")}</p>
                      </div>
                    )}

                    <Block title={t("Обсуждали", "Besprochen")} text={row.topics} />
                    <Block title={t("К чему пришли", "Beschlüsse")} text={row.decisions} />
                    <Block title={t("Кто что делает", "Aufgaben")} text={row.actions} />

                    {row.next_meeting && (
                      <p className="flex items-center gap-2 text-[13px] font-semibold text-[#9a6b00]">
                        <CalendarDays size={14} />
                        {t("Следующая встреча", "Nächstes Treffen")}: {fmtDate(row.next_meeting, true)}
                      </p>
                    )}

                    {!row.topics && !row.decisions && !row.actions && (
                      <p className="text-[13px] text-[#8a8678]">{t("Записей пока нет.", "Noch keine Einträge.")}</p>
                    )}

                    <div className="flex flex-wrap gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => edit(row)}
                        className="flex h-9 items-center gap-1.5 rounded-[10px] bg-[#1b2431] px-3.5 text-[12px] font-bold text-white"
                      >
                        <Pencil size={13} />
                        {t("Править", "Bearbeiten")}
                      </button>
                      <button
                        type="button"
                        onClick={() => copyText(row)}
                        className="flex h-9 items-center gap-1.5 rounded-[10px] border border-[#e2dcc8] px-3.5 text-[12px] font-bold text-[#5b5a50]"
                      >
                        {copied === row.id ? <Check size={13} /> : <Copy size={13} />}
                        {copied === row.id ? t("Скопировано", "Kopiert") : t("Копировать текст", "Text kopieren")}
                      </button>
                      {(mine || canManage) && (
                        <button
                          type="button"
                          onClick={() => remove(row)}
                          aria-label={t("Удалить", "Löschen")}
                          className="ml-auto flex h-9 w-9 items-center justify-center rounded-[10px] text-[#a1a4a0] active:bg-black/5"
                        >
                          <Trash2 size={15} />
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {draft && (
        <Sheet
          title={draft.id ? t("Протокол встречи", "Protokoll bearbeiten") : t("Новый протокол", "Neues Protokoll")}
          onClose={() => setDraft(null)}
        >
          <div className="space-y-3.5">
            <div className="grid grid-cols-[1fr_auto] gap-2">
              <div>
                <label className={labelCls}>{t("Название встречи", "Titel")}</label>
                <input
                  value={draft.title}
                  onChange={(e) => setDraft({ ...draft, title: e.target.value })}
                  placeholder={t("Например: Планёрка команды", "z. B. Teamsitzung")}
                  className={inputCls}
                />
              </div>
              <div>
                <label className={labelCls}>{t("Дата", "Datum")}</label>
                <input
                  type="date"
                  value={draft.meeting_date}
                  onChange={(e) => setDraft({ ...draft, meeting_date: e.target.value })}
                  className={`${inputCls} w-[150px]`}
                />
              </div>
            </div>

            <div>
              <label className={labelCls}>{t("Ответственный (кто ведёт запись)", "Verantwortlich (Protokollführung)")}</label>
              <input
                value={draft.responsible}
                onChange={(e) => setDraft({ ...draft, responsible: e.target.value })}
                list="protocol-people"
                className={inputCls}
              />
              <datalist id="protocol-people">
                {people.map((name) => (
                  <option key={name} value={name} />
                ))}
              </datalist>
            </div>

            {people.length > 0 && (
              <div>
                <label className={labelCls}>{t("Кто был (нажмите на имя)", "Wer war da (Name antippen)")}</label>
                <div className="flex flex-wrap gap-1.5">
                  {people.map((name) => {
                    const on = draft.attendees.includes(name);

                    return (
                      <button
                        key={name}
                        type="button"
                        onClick={() => toggleAttendee(name)}
                        className={`h-9 rounded-full border px-3.5 text-[13px] font-semibold ${
                          on ? "border-[#ffc93c] bg-[#ffc93c] text-[#1b2431]" : "border-[#e2dcc8] bg-white text-[#6f6a5c]"
                        }`}
                      >
                        {name}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {lastDecisions && (
              <div className="rounded-[14px] bg-[#fff8e1] px-3.5 py-3">
                <p className={labelCls}>{t("С прошлой встречи: кто что делает", "Vom letzten Treffen: Aufgaben")}</p>
                <p className="whitespace-pre-wrap text-[13px] leading-5 text-[#6f5a1a]">{lastDecisions}</p>
              </div>
            )}

            <div>
              <label className={labelCls}>{t("Что обсуждали", "Was wurde besprochen")}</label>
              <textarea
                rows={4}
                value={draft.topics}
                onChange={(e) => setDraft({ ...draft, topics: e.target.value })}
                className={inputCls}
              />
            </div>

            <div>
              <label className={labelCls}>{t("К чему пришли", "Beschlüsse")}</label>
              <textarea
                rows={3}
                value={draft.decisions}
                onChange={(e) => setDraft({ ...draft, decisions: e.target.value })}
                className={inputCls}
              />
            </div>

            <div>
              <label className={labelCls}>{t("Кто что делает и до когда", "Wer macht was bis wann")}</label>
              <textarea
                rows={3}
                value={draft.actions}
                onChange={(e) => setDraft({ ...draft, actions: e.target.value })}
                className={inputCls}
              />
            </div>

            <div>
              <label className={labelCls}>{t("Следующая встреча", "Nächstes Treffen")}</label>
              <input
                type="date"
                value={draft.next_meeting}
                onChange={(e) => setDraft({ ...draft, next_meeting: e.target.value })}
                className={inputCls}
              />
            </div>

            <button
              type="button"
              disabled={saving || !draft.title.trim()}
              onClick={save}
              className="flex h-12 w-full items-center justify-center rounded-[14px] bg-[#1b2431] text-[15px] font-bold text-[#ffc93c] disabled:opacity-40"
            >
              {saving ? <Loader2 size={18} className="animate-spin" /> : t("Сохранить", "Speichern")}
            </button>
          </div>
        </Sheet>
      )}
    </div>
  );
}