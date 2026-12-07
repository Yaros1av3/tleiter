"use client";

import { Check, ClipboardCheck, Search } from "lucide-react";
import { useEffect, useMemo, useState } from "react";

import { useToast } from "@/components/ToastProvider";
import { bcCall } from "@/lib/bcAdminClient";

type Lesson = {
  id: number;
  date: string;
  service: string;
  title_de: string | null;
  title_ru: string | null;
};

type Person = {
  id: number;
  first_name: string;
  last_name: string;
  nickname: string;
  avatar_url: string | null;
  present: boolean;
  rsvp: boolean;
};

type Journal = {
  lessons: Lesson[];
  entry: Lesson | null;
  participants: Person[];
  counts: Record<string, number>;
};

const NAVY = "#1B2431";
const YELLOW = "#FFC93C";

function nameOf(p: Person) {
  return `${p.first_name} ${p.last_name}`.trim() || p.nickname;
}

function Face({ p }: { p: Person }) {
  if (p.avatar_url) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={p.avatar_url}
        alt=""
        loading="lazy"
        className="h-11 w-11 shrink-0 rounded-full object-cover"
      />
    );
  }

  return (
    <div
      className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-sm font-bold"
      style={{ background: "#FFF3CF", color: "#8a6400" }}
    >
      {`${p.first_name[0] ?? ""}${p.last_name[0] ?? ""}`.toUpperCase() ||
        p.nickname.slice(0, 2).toUpperCase()}
    </div>
  );
}

export default function TeensJournal({
  isRu,
  onChanged,
}: {
  isRu: boolean;
  onChanged: () => void;
}) {
  const t = (ru: string, de: string) => (isRu ? ru : de);
  const toast = useToast();

  const [journal, setJournal] = useState<Journal | null>(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [search, setSearch] = useState("");
  const [entryId, setEntryId] = useState<number | null>(null);

  async function load(entry?: number | null) {
    const query = entry ? `?entry=${entry}` : "";
    const { ok, data } = await bcCall<Journal>(
      "GET",
      `/api/teens-attendance${query}`,
    );

    if (!ok || !data.lessons) {
      setFailed(true);
    } else {
      setFailed(false);
      setJournal(data as Journal);
      setEntryId((data as Journal).entry?.id ?? null);
    }

    setLoading(false);
  }

  useEffect(() => {
    load();
  }, []);

  const people = useMemo(() => {
    const q = search.trim().toLocaleLowerCase();
    const list = (journal?.participants ?? []).filter(
      (p) => !q || `${nameOf(p)} ${p.nickname}`.toLocaleLowerCase().includes(q),
    );

    /* записавшиеся сверху, потом остальные */
    return [...list].sort(
      (a, b) =>
        Number(b.rsvp) - Number(a.rsvp) ||
        nameOf(a).localeCompare(nameOf(b), isRu ? "ru" : "de"),
    );
  }, [journal, search, isRu]);

  const presentCount = (journal?.participants ?? []).filter(
    (p) => p.present,
  ).length;
  const rsvpCount = (journal?.participants ?? []).filter((p) => p.rsvp).length;
  const noShow = (journal?.participants ?? []).filter(
    (p) => p.rsvp && !p.present,
  ).length;

  async function mark(ids: number[], present: boolean) {
    if (!journal?.entry || ids.length === 0) return;

    const entry = journal.entry;

    /* сразу показываем результат, при ошибке вернём */
    const before = journal;
    setJournal({
      ...journal,
      participants: journal.participants.map((p) =>
        ids.includes(p.id) ? { ...p, present } : p,
      ),
    });

    const { ok } = await bcCall("POST", "/api/teens-attendance", {
      entry_id: entry.id,
      participant_ids: ids,
      present,
    });

    if (!ok) {
      setJournal(before);
      toast.error(
        t(
          "Не удалось сохранить отметку.",
          "Die Markierung konnte nicht gespeichert werden.",
        ),
      );
      return;
    }

    onChanged();
  }

  if (loading) {
    return (
      <div className="flex min-h-[220px] items-center justify-center text-sm text-neutral-400">
        {t("Загрузка...", "Wird geladen...")}
      </div>
    );
  }

  if (failed || !journal) {
    return (
      <div className="rounded-2xl border border-neutral-200 bg-white p-6 text-center text-sm text-neutral-600">
        {t(
          "Не удалось загрузить журнал. Проверьте, что SQL для журнала выполнен.",
          "Das Journal konnte nicht geladen werden. Wurde das SQL ausgeführt?",
        )}
      </div>
    );
  }

  if (!journal.entry) {
    return (
      <div className="rounded-2xl border border-neutral-200 bg-white p-6 text-center text-sm text-neutral-600">
        {t(
          "В расписании пока нет прошедших уроков.",
          "Im Plan gibt es noch keine vergangenen Unterrichte.",
        )}
      </div>
    );
  }

  const entry = journal.entry;

  return (
    <div>
      {/* lessons */}
      <div className="mb-3 flex gap-2 overflow-x-auto pb-1">
        {journal.lessons.map((lesson) => {
          const active = lesson.id === entryId;
          const count = journal.counts[lesson.id] ?? 0;

          return (
            <button
              key={lesson.id}
              type="button"
              onClick={() => {
                setEntryId(lesson.id);
                load(lesson.id);
              }}
              className={`shrink-0 rounded-2xl border px-3 py-2 text-left transition-colors ${
                active
                  ? "border-[#1B2431] bg-[#1B2431] text-white"
                  : "border-neutral-200 bg-white text-neutral-700 hover:bg-neutral-50"
              }`}
            >
              <div className="text-sm font-semibold">
                {new Date(`${lesson.date}T12:00:00`).toLocaleDateString(
                  isRu ? "ru-RU" : "de-DE",
                  { day: "2-digit", month: "2-digit" },
                )}{" "}
                · {lesson.service}
              </div>
              <div
                className={`text-[11px] ${active ? "text-white/60" : "text-neutral-400"}`}
              >
                {count} {t("был(и)", "da")}
              </div>
            </button>
          );
        })}
      </div>

      {/* header */}
      <div className="mb-3 rounded-2xl border border-neutral-200 bg-white p-4 shadow-sm">
        <div className="flex items-center gap-3">
          <div
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl"
            style={{ background: YELLOW, color: NAVY }}
          >
            <ClipboardCheck size={19} />
          </div>
          <div className="min-w-0">
            <div className="truncate text-sm font-bold">
              {(isRu
                ? entry.title_ru || entry.title_de
                : entry.title_de || entry.title_ru) ||
                t("Урок", "Unterricht")}
            </div>
            <div className="text-xs text-neutral-500">
              {t("Отмечено", "Markiert")}: <b>{presentCount}</b>
              {" · "}
              {t("записались", "angemeldet")}: <b>{rsvpCount}</b>
              {noShow > 0 && (
                <>
                  {" · "}
                  {t("не пришли", "nicht gekommen")}: <b>{noShow}</b>
                </>
              )}
            </div>
          </div>
        </div>

        <div className="mt-3 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() =>
              mark(
                journal.participants
                  .filter((p) => p.rsvp && !p.present)
                  .map((p) => p.id),
                true,
              )
            }
            disabled={journal.participants.every((p) => !p.rsvp || p.present)}
            className="h-10 rounded-xl px-4 text-sm font-semibold disabled:opacity-40"
            style={{ background: YELLOW, color: NAVY }}
          >
            {t("Отметить всех записавшихся", "Alle Angemeldeten markieren")}
          </button>

          <button
            type="button"
            onClick={() =>
              mark(
                journal.participants.filter((p) => p.present).map((p) => p.id),
                false,
              )
            }
            disabled={presentCount === 0}
            className="h-10 rounded-xl border border-neutral-200 bg-white px-4 text-sm font-semibold text-neutral-600 disabled:opacity-40"
          >
            {t("Снять все", "Alle entfernen")}
          </button>
        </div>
      </div>

      {/* search */}
      <div className="relative mb-3">
        <Search
          size={16}
          className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400"
        />
        <input
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder={t("Найти подростка...", "Teen suchen...")}
          className="h-12 w-full rounded-2xl border border-neutral-200 bg-white pl-10 pr-4 text-sm shadow-sm outline-none focus:border-[#FFC93C]"
        />
      </div>

      {/* people */}
      <section className="overflow-hidden rounded-[26px] border border-neutral-200 bg-white shadow-[0_8px_30px_rgba(15,23,42,0.05)]">
        {people.length === 0 ? (
          <div className="flex min-h-[160px] items-center justify-center px-6 text-center text-sm text-neutral-500">
            {journal.participants.length === 0
              ? t(
                  "Пока нет подростков с кабинетом.",
                  "Noch keine Teens mit Cabinet.",
                )
              : t("Никого не найдено", "Niemand gefunden")}
          </div>
        ) : (
          <div className="divide-y divide-neutral-100">
            {people.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => mark([p.id], !p.present)}
                className={`flex w-full items-center gap-3 px-3 py-3 text-left transition-colors sm:px-5 ${
                  p.present ? "bg-[#FFF8E1]" : "hover:bg-[#FAF8F3]"
                }`}
              >
                <Face p={p} />

                <div className="min-w-0 flex-1">
                  <div className="truncate text-[15px] font-semibold">
                    {nameOf(p)}
                  </div>
                  <div className="mt-0.5 text-xs text-neutral-400">
                    {p.rsvp
                      ? t("записался на урок", "zum Unterricht angemeldet")
                      : t("не записывался", "nicht angemeldet")}
                  </div>
                </div>

                <span
                  className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border-2 transition-colors ${
                    p.present
                      ? "border-[#FFC93C] bg-[#FFC93C] text-[#1B2431]"
                      : "border-neutral-300 text-transparent"
                  }`}
                >
                  <Check size={18} strokeWidth={3} />
                </span>
              </button>
            ))}
          </div>
        )}
      </section>

      <p className="mt-3 text-center text-[11px] text-neutral-400">
        {t(
          "В журнале только подростки с кабинетом. Серия и уровни считаются по этим отметкам.",
          "Im Journal stehen nur Teens mit Cabinet. Serie und Level zählen nach diesen Markierungen.",
        )}
      </p>
    </div>
  );
}