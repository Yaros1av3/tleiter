"use client";

import GamesHub from "@/components/games/GamesHub";
import {
  ArrowLeft,
  Bell,
  Gift,
  CalendarDays,
  Check,
  ChevronDown,
  Copy,
  ExternalLink,
  Flame,
  Loader2,
  Pencil,
  Search,
  Trash2,
  Users,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { useLanguage } from "@/components/LanguageProvider";
import { useToast } from "@/components/ToastProvider";
import {
  Avatar,
  TeenDetailSheet,
  fullName,
  daysSince,
  type Overview,
  type Teen,
} from "@/components/TeenDetail";
import { bcCall } from "@/lib/bcAdminClient";
import { notifyEvent } from "@/lib/notify";
import { shortTitle } from "@/lib/shortTitle";
import { supabase } from "@/lib/supabase";
import { levelOf } from "@/lib/teensProgress";

/* ============================================================
 * TYPES
 * ============================================================ */

type Person = {
  id: number;
  teen_id: number | null;
  first_name: string;
  last_name: string;
  nickname: string;
  avatar_url: string | null;
  service: string | null;
};

type RsvpRow = {
  id: number;
  first_name: string;
  last_name: string;
  teen_id: number | null;
  participant_id: number | null;
};

type Lesson = {
  id: number;
  date: string;
  service: string;
  title_de: string | null;
  title_ru: string | null;
  teen_title_de: string | null;
  teen_title_ru: string | null;
  teen_text_de: string | null;
  teen_text_ru: string | null;
  serving: string[];
  mine: boolean;
  rsvp: RsvpRow[];
  marked: number[];
  selfMarked: number[];
  absences: { id: number; participant_id: number; reason: string | null; status: string }[];
  none: boolean;
  started: boolean;
  needs_mark: boolean;
};

type LessonsData = {
  me: { isAdmin: boolean; memberId: number | null };
  today: string;
  lessons: Lesson[];
  participants: Person[];
};

type EventRow = {
  id: number;
  title: string;
  start_at: string;
  category: string;
  show_teens: boolean | null;
  form_id: number | null;
};

type FormOption = {
  id: number;
  title_de: string;
  title_ru: string;
  is_open: boolean;
};

type Draft = { title: string; text: string };
type Tab = "lessons" | "teens" | "forteens" | "games";
type TeenFilter = "all" | "streak" | "idle";

const NAVY = "#1b2431";
const YELLOW = "#ffc93c";

const label = "text-[10px] font-bold uppercase tracking-[0.14em] text-[#9a9585]";
const card = "rounded-[22px] border border-[#e9e3d3] bg-white";
const inputCls =
  "w-full rounded-xl border border-[#e4e2d9] bg-white px-3 py-2.5 text-[14px] outline-none focus:border-[#1b2431]";

function personName(p: { first_name: string; last_name: string; nickname?: string }) {
  return `${p.first_name} ${p.last_name}`.trim() || p.nickname || "?";
}

/* ============================================================
 * PAGE
 * ============================================================ */

export default function TeensCabinetUnifiedPage() {
  const router = useRouter();
  const toast = useToast();
  const { language } = useLanguage();
  const isRu = language === "ru";
  const t = (ru: string, de: string) => (isRu ? ru : de);
  const locale = isRu ? "ru-RU" : "de-DE";

  const [tab, setTab] = useState<Tab>("lessons");
  const [data, setData] = useState<LessonsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);

  const [overview, setOverview] = useState<Overview | null>(null);
  const [openLesson, setOpenLesson] = useState<number | null>(null);
  const [pastOpen, setPastOpen] = useState(false);
  const focusRef = useRef<HTMLDivElement | null>(null);

  const [teenSearch, setTeenSearch] = useState("");
  const [teenFilter, setTeenFilter] = useState<TeenFilter>("all");
  const [openTeen, setOpenTeen] = useState<number | null>(null);
  const [awardOnOpen, setAwardOnOpen] = useState(false);

  const [events, setEvents] = useState<EventRow[]>([]);
  const [forms, setForms] = useState<FormOption[]>([]);
  const [eventsLoaded, setEventsLoaded] = useState(false);
  const [copied, setCopied] = useState(false);

  const isAdmin = data?.me.isAdmin ?? overview?.me.isAdmin ?? false;

  /* ---------- загрузка ---------- */

  const loadLessons = useCallback(async () => {
    const { ok, data: result } = await bcCall<LessonsData>(
      "GET",
      "/api/teens-lessons",
    );

    if (!ok || !result.lessons) {
      setFailed(true);
    } else {
      setFailed(false);
      setData(result as LessonsData);
    }

    setLoading(false);
  }, []);

  const loadOverview = useCallback(async () => {
    const { ok, data: result } = await bcCall<Overview>(
      "GET",
      "/api/teens-overview",
    );

    if (ok && result.participants) setOverview(result as Overview);
  }, []);

  const loadEvents = useCallback(async () => {
    const [{ data: eventData }, { data: formData }] = await Promise.all([
      supabase
        .from("events")
        .select("id, title, start_at, category, show_teens, form_id")
        .gte("end_at", new Date().toISOString())
        .neq("category", "work")
        .order("start_at", { ascending: true })
        .limit(40),
      supabase
        .from("forms")
        .select("id, title_de, title_ru, is_open")
        .order("created_at", { ascending: false })
        .limit(40),
    ]);

    setEvents((eventData ?? []) as EventRow[]);
    setForms((formData ?? []) as FormOption[]);
    setEventsLoaded(true);
  }, []);

  useEffect(() => {
    loadLessons();
    loadOverview();

    try {
      const params = new URLSearchParams(window.location.search);
      const entry = Number(params.get("entry"));

      if (entry) setOpenLesson(entry);

      const wanted = params.get("tab");
      if (wanted === "teens" || wanted === "forteens" || wanted === "games") setTab(wanted);
    } catch {
      /* без параметров просто открываем уроки */
    }
  }, [loadLessons, loadOverview]);

  useEffect(() => {
    if (tab === "forteens" && !eventsLoaded) loadEvents();
  }, [tab, eventsLoaded, loadEvents]);

  /* ---------- уроки ---------- */

  const groups = useMemo(() => {
    const lessons = data?.lessons ?? [];

    const need = lessons
      .filter((lesson) => lesson.needs_mark)
      .sort((a, b) => b.date.localeCompare(a.date));

    const upcoming = lessons
      .filter((lesson) => !lesson.started)
      .sort(
        (a, b) =>
          a.date.localeCompare(b.date) || a.service.localeCompare(b.service),
      )
      .slice(0, 4);

    const past = lessons
      .filter((lesson) => lesson.started && !lesson.needs_mark)
      .sort(
        (a, b) =>
          b.date.localeCompare(a.date) || b.service.localeCompare(a.service),
      )
      .slice(0, 8);

    return { need, upcoming, past };
  }, [data]);

  /* если пришли по ссылке на урок, который в «прошедших», раскрываем их */
  useEffect(() => {
    if (openLesson && groups.past.some((lesson) => lesson.id === openLesson)) {
      setPastOpen(true);
    }
  }, [openLesson, groups.past]);

  useEffect(() => {
    if (!loading && openLesson) {
      const timeout = setTimeout(
        () =>
          focusRef.current?.scrollIntoView({
            behavior: "smooth",
            block: "start",
          }),
        250,
      );

      return () => clearTimeout(timeout);
    }
  }, [loading, openLesson, pastOpen]);

  async function mark(lesson: Lesson, ids: number[], present: boolean) {
    if (ids.length === 0 || !data) return;

    const before = data;

    setData({
      ...data,
      lessons: data.lessons.map((item) => {
        if (item.id !== lesson.id) return item;

        const set = new Set(item.marked);
        for (const id of ids) {
          if (present) set.add(id);
          else set.delete(id);
        }

        const marked = Array.from(set);

        return {
          ...item,
          marked,
          none: marked.length > 0 ? false : item.none,
          needs_mark: item.started && marked.length === 0 && !item.none,
        };
      }),
    });

    const { ok } = await bcCall("POST", "/api/teens-attendance", {
      entry_id: lesson.id,
      participant_ids: ids,
      present,
    });

    if (!ok) {
      setData(before);
      toast.error(
        t(
          "Не удалось сохранить отметку.",
          "Die Markierung konnte nicht gespeichert werden.",
        ),
      );
      return;
    }

    loadOverview();
  }

  async function setNone(lesson: Lesson, none: boolean) {
    if (!data) return;

    const before = data;

    setData({
      ...data,
      lessons: data.lessons.map((item) =>
        item.id === lesson.id
          ? { ...item, none, needs_mark: item.started && item.marked.length === 0 && !none }
          : item,
      ),
    });

    const { ok } = await bcCall("POST", "/api/teens-attendance", {
      entry_id: lesson.id,
      none,
    });

    if (!ok) {
      setData(before);
      toast.error(t("Не удалось сохранить.", "Speichern fehlgeschlagen."));
    }
  }

  async function decideAbsence(lessonId: number, absenceId: number, status: string) {
    if (!data) return;

    const before = data;

    setData({
      ...data,
      lessons: data.lessons.map((lesson) =>
        lesson.id === lessonId
          ? {
              ...lesson,
              absences: lesson.absences.map((a) => (a.id === absenceId ? { ...a, status } : a)),
            }
          : lesson,
      ),
    });

    const { ok } = await bcCall("POST", "/api/teens-absence", { id: absenceId, status });

    if (!ok) {
      setData(before);
      toast.error(t("Не удалось сохранить.", "Speichern fehlgeschlagen."));
    }
  }

  function Absences({ lesson }: { lesson: Lesson }) {
    if (lesson.absences.length === 0) return null;

    const nameOf = (pid: number) => {
      const p = data?.participants.find((x) => x.id === pid);
      return p ? personName(p) : "?";
    };

    return (
      <div className="mb-3">
        <p className={`${label} mb-1`}>{t("Не смогут, причины", "Absagen mit Grund")}</p>
        <ul className="divide-y divide-[#f0ebdc] rounded-2xl border border-[#f0ebdc]">
          {lesson.absences.map((a) => (
            <li key={a.id} className="px-3 py-2.5">
              <p className="text-[14px] font-semibold">{nameOf(a.participant_id)}</p>
              {a.reason && <p className="mt-0.5 text-[13px] leading-5 text-[#6f6a5c]">{a.reason}</p>}

              <div className="mt-2 flex gap-2">
                {(
                  [
                    ["excused", t("Уважительная", "Gültig")],
                    ["declined", t("Нет", "Nein")],
                  ] as [string, string][]
                ).map(([status, text]) => (
                  <button
                    key={status}
                    type="button"
                    onClick={() => decideAbsence(lesson.id, a.id, a.status === status ? "pending" : status)}
                    className={`h-8 rounded-full px-3.5 text-[12px] font-bold ${
                      a.status === status
                        ? status === "excused"
                          ? "bg-emerald-500 text-white"
                          : "bg-[#1b2431] text-white"
                        : "border border-[#e2dcc8] text-[#6f6a5c]"
                    }`}
                  >
                    {text}
                  </button>
                ))}
                {a.status === "pending" && (
                  <span className="self-center text-[11px] font-semibold text-red-500">
                    {t("ждёт решения", "wartet auf Entscheidung")}
                  </span>
                )}
              </div>
            </li>
          ))}
        </ul>
      </div>
    );
  }

  async function removeRsvp(lessonId: number, rsvpId: number) {
    if (!data) return;

    setData({
      ...data,
      lessons: data.lessons.map((lesson) =>
        lesson.id === lessonId
          ? {
              ...lesson,
              rsvp: lesson.rsvp.filter((row) => row.id !== rsvpId),
            }
          : lesson,
      ),
    });

    await supabase.from("lesson_rsvp").delete().eq("id", rsvpId);
  }

  async function saveTexts(lesson: Lesson, draft: Draft) {
    const german = lesson.service === "10:00";

    const payload = german
      ? {
          teen_title_de: draft.title.trim() || null,
          teen_text_de: draft.text.trim() || null,
        }
      : {
          teen_title_ru: draft.title.trim() || null,
          teen_text_ru: draft.text.trim() || null,
        };

    const { error } = await supabase
      .from("schedule_entries")
      .update(payload)
      .eq("id", lesson.id);

    if (error) {
      console.error("Save teen text error:", error);
      toast.error(t("Не удалось сохранить.", "Speichern fehlgeschlagen."));
      return false;
    }

    toast.success(t("Сохранено", "Gespeichert"));
    await loadLessons();
    return true;
  }

  /* ---------- подростки ---------- */

  const teens = useMemo(
    () => (overview?.participants ?? []).filter((teen) => !teen.is_guest),
    [overview],
  );

  const summary = useMemo(() => {
    const active7 = teens.filter((teen) => {
      const d = daysSince(teen.last_login_at);
      return d !== null && d <= 7;
    }).length;

    const chart = overview?.lessonsChart ?? [];
    const lastFour = chart.slice(-4);
    const avg = lastFour.length
      ? Math.round(
          (lastFour.reduce((sum, item) => sum + item.count, 0) /
            lastFour.length) *
            10,
        ) / 10
      : 0;

    return { active7, avg };
  }, [teens, overview]);

  const isIdle = (teen: Teen) => {
    const last = teen.lessonDates.slice(-3);
    const set = new Set(teen.attended);

    return last.length >= 3 && last.every((date) => !set.has(date));
  };

  const teenList = useMemo(() => {
    const query = teenSearch.trim().toLocaleLowerCase();

    return teens
      .filter((teen) => {
        if (
          query &&
          !`${teen.first_name} ${teen.last_name} ${teen.nickname}`
            .toLocaleLowerCase()
            .includes(query)
        ) {
          return false;
        }

        if (teenFilter === "streak") return teen.stats.alive;
        if (teenFilter === "idle") return isIdle(teen);

        return true;
      })
      .sort((a, b) => fullName(a).localeCompare(fullName(b), locale));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [teens, teenSearch, teenFilter, locale]);

  const openedTeen = teens.find((teen) => teen.id === openTeen) ?? null;

  /* ---------- «для подростков» ---------- */

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}/t`);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      /* без буфера обмена ничего не делаем */
    }
  }

  async function toggleEvent(event: EventRow) {
    const next = !event.show_teens;

    setEvents((current) =>
      current.map((row) =>
        row.id === event.id ? { ...row, show_teens: next } : row,
      ),
    );

    const { error } = await supabase
      .from("events")
      .update({ show_teens: next })
      .eq("id", event.id);

    if (error) {
      console.error("Toggle show_teens error:", error);
      toast.error(t("Не удалось изменить.", "Änderung fehlgeschlagen."));
      loadEvents();
    }
  }

  async function setEventForm(event: EventRow, value: string) {
    const formId = value ? Number(value) : null;

    setEvents((current) =>
      current.map((row) =>
        row.id === event.id ? { ...row, form_id: formId } : row,
      ),
    );

    const { error } = await supabase
      .from("events")
      .update({ form_id: formId })
      .eq("id", event.id);

    if (error) {
      console.error("Set event form error:", error);
      toast.error(
        t("Не удалось привязать форму.", "Formular konnte nicht verknüpft werden."),
      );
      loadEvents();
    }
  }

  async function notifyTeens(event: EventRow) {
    const ok = window.confirm(
      t(
        `Отправить подросткам уведомление о событии «${event.title}»?`,
        `Teens über „${event.title}“ benachrichtigen?`,
      ),
    );

    if (!ok) return;

    await notifyEvent({ type: "teen-event", eventId: event.id });
    toast.success(t("Уведомление отправлено", "Benachrichtigung gesendet"));
  }

  const dateLabel = (date: string) =>
    new Date(`${date}T12:00:00`).toLocaleDateString(locale, {
      weekday: "long",
      day: "numeric",
      month: "long",
    });

  const eventDate = (iso: string) =>
    new Date(iso).toLocaleDateString(locale, {
      weekday: "short",
      day: "numeric",
      month: "short",
      timeZone: "Europe/Berlin",
    });

  /* ---------- одна карточка урока ---------- */

  function LessonCard({ lesson }: { lesson: Lesson }) {
    const german = lesson.service === "10:00";
    const topic =
      (german
        ? lesson.title_de || lesson.title_ru
        : lesson.title_ru || lesson.title_de) || "";

    const open = openLesson === lesson.id;
    const present = lesson.marked.length;
    const signed = lesson.rsvp.length;

    return (
      <div
        ref={open ? focusRef : undefined}
        className={`${card} overflow-hidden ${
          lesson.needs_mark ? "border-red-300 ring-1 ring-red-200" : ""
        }`}
      >
        <button
          type="button"
          onClick={() => setOpenLesson(open ? null : lesson.id)}
          className="flex w-full items-center justify-between gap-3 px-4 py-3.5 text-left text-white"
          style={{ background: NAVY }}
        >
          <div className="min-w-0">
            <p
              className="text-[12px] font-bold capitalize"
              style={{ color: YELLOW }}
            >
              {dateLabel(lesson.date)} · {lesson.service} ·{" "}
              {german ? "DE" : "RU"}
            </p>
            <p className="mt-0.5 line-clamp-2 text-[14px] font-bold leading-snug">
              {topic || t("Урок", "Unterricht")}
            </p>
            {lesson.needs_mark && (
              <p className="mt-1 inline-flex items-center gap-1.5 rounded-full bg-red-500 px-2.5 py-0.5 text-[11px] font-bold">
                {lesson.mine
                  ? t("Вы служите. Отметьте, кто был", "Du dienst. Markiere, wer da war")
                  : t("Нужно отметить, кто был", "Anwesenheit fehlt")}
              </p>
            )}
          </div>

          <div className="flex shrink-0 flex-col items-end gap-1">
            <span
              className="flex items-center gap-1.5 rounded-full px-3 py-1 text-[13px] font-extrabold"
              style={{ background: YELLOW, color: NAVY }}
            >
              <Users size={13} />
              {lesson.started ? `${present}/${signed}` : signed}
            </span>
            <ChevronDown
              size={14}
              className={`text-white/50 transition-transform ${open ? "rotate-180" : ""}`}
            />
          </div>
        </button>

        {open &&
          (lesson.started ? (
            <Journal lesson={lesson} />
          ) : (
            <Upcoming lesson={lesson} topic={topic} />
          ))}
      </div>
    );
  }

  /* ---------- журнал прошедшего урока ---------- */

  function Journal({ lesson }: { lesson: Lesson }) {
    const [search, setSearch] = useState("");

    const markedSet = new Set(lesson.marked);
    const rsvpIds = new Set(
      lesson.rsvp
        .map((row) => row.participant_id)
        .filter((id): id is number => id != null),
    );

    const people = (data?.participants ?? [])
      .filter((p) => !p.service || p.service === lesson.service || markedSet.has(p.id))
      .filter((p) => {
        const q = search.trim().toLocaleLowerCase();
        return !q || personName(p).toLocaleLowerCase().includes(q);
      })
      .sort(
        (a, b) =>
          Number(rsvpIds.has(b.id)) - Number(rsvpIds.has(a.id)) ||
          personName(a).localeCompare(personName(b), locale),
      );

    const unmarkedRsvp = Array.from(rsvpIds).filter((id) => !markedSet.has(id));
    const noShow = unmarkedRsvp.length;
    const noneAllowed = lesson.marked.length === 0;

    return (
      <div className="p-4">
        <p className="mb-3 text-[12px] text-[#6f6a5c]">
          {t("Были", "Da")}: <b>{lesson.marked.length}</b>
          {" · "}
          {t("записались", "angemeldet")}: <b>{rsvpIds.size}</b>
          {noShow > 0 && (
            <>
              {" · "}
              <span className="font-semibold text-red-600">
                {t("не пришли", "nicht gekommen")}: {noShow}
              </span>
            </>
          )}
        </p>

        {unmarkedRsvp.length > 0 && (
          <button
            type="button"
            onClick={() => mark(lesson, unmarkedRsvp, true)}
            className="mb-3 h-11 w-full rounded-xl text-[14px] font-bold"
            style={{ background: YELLOW, color: NAVY }}
          >
            {t("Отметить всех записавшихся", "Alle Angemeldeten markieren")}
          </button>
        )}

        <Absences lesson={lesson} />

        {noneAllowed &&
          (lesson.none ? (
            <div className="mb-3 flex items-center justify-between rounded-xl bg-[#f3f1ea] px-4 py-3">
              <span className="text-[13px] font-semibold text-[#6f6a5c]">
                {t("Отмечено: никто не пришёл", "Markiert: niemand war da")}
              </span>
              <button
                type="button"
                onClick={() => setNone(lesson, false)}
                className="text-[12px] font-bold text-[#9a6b00] underline"
              >
                {t("Отменить", "Rückgängig")}
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setNone(lesson, true)}
              className="mb-3 h-11 w-full rounded-xl border border-[#e0dccb] bg-white text-[14px] font-bold text-[#6f6a5c]"
            >
              {t("Никто не пришёл", "Niemand war da")}
            </button>
          ))}

        {(data?.participants.length ?? 0) > 10 && (
          <div className="relative mb-3">
            <Search
              size={15}
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#9a9585]"
            />
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder={t("Найти подростка...", "Teen suchen...")}
              className={`${inputCls} pl-9`}
            />
          </div>
        )}

        {people.length === 0 ? (
          <p className="py-4 text-center text-sm text-[#8a8678]">
            {t(
              "Пока нет подростков с кабинетом.",
              "Noch keine Teens mit Cabinet.",
            )}
          </p>
        ) : (
          <ul className="divide-y divide-[#f0ebdc] overflow-hidden rounded-2xl border border-[#f0ebdc]">
            {people.map((p) => {
              const on = markedSet.has(p.id);
              const signedUp = rsvpIds.has(p.id);

              return (
                <li key={p.id}>
                  <button
                    type="button"
                    onClick={() => mark(lesson, [p.id], !on)}
                    className={`flex w-full items-center gap-3 px-3 py-2.5 text-left transition-colors ${
                      on ? "bg-[#fff8e1]" : "active:bg-[#faf8f3]"
                    }`}
                  >
                    {p.avatar_url ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={p.avatar_url}
                        alt=""
                        loading="lazy"
                        className="h-10 w-10 shrink-0 rounded-full object-cover"
                      />
                    ) : (
                      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#fff3cf] text-[13px] font-bold text-[#8a6400]">
                        {`${p.first_name[0] ?? ""}${p.last_name[0] ?? ""}`.toUpperCase()}
                      </span>
                    )}

                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[14px] font-semibold">
                        {personName(p)}
                      </span>
                      <span className="block text-[11px] text-[#9a9585]">
                        {on && lesson.selfMarked.includes(p.id)
                          ? t("отметил сам", "selbst markiert")
                          : lesson.absences.some((a) => a.participant_id === p.id && a.status === "excused")
                            ? t("уважительная причина", "gültiger Grund")
                            : signedUp
                              ? t("записался", "angemeldet")
                              : t("не записывался", "nicht angemeldet")}
                      </span>
                    </span>

                    <span
                      className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border-2 ${
                        on
                          ? "border-[#ffc93c] bg-[#ffc93c] text-[#1b2431]"
                          : "border-[#d6d2c3] text-transparent"
                      }`}
                    >
                      <Check size={17} strokeWidth={3} />
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}

        {lesson.marked.length > 0 && (
          <button
            type="button"
            onClick={() => mark(lesson, lesson.marked, false)}
            className="mt-3 text-[12px] font-semibold text-[#8a8678] underline"
          >
            {t("Снять все отметки", "Alle Markierungen entfernen")}
          </button>
        )}
      </div>
    );
  }

  /* ---------- ближайший урок ---------- */

  function Upcoming({ lesson, topic }: { lesson: Lesson; topic: string }) {
    const german = lesson.service === "10:00";
    const teenTitle = (german ? lesson.teen_title_de : lesson.teen_title_ru) || "";

    const [editing, setEditing] = useState(false);
    const [saving, setSaving] = useState(false);
    const [draft, setDraft] = useState<Draft>({
      title: teenTitle,
      text: (german ? lesson.teen_text_de : lesson.teen_text_ru) ?? "",
    });

    return (
      <div className="space-y-3 p-4">
        <div>
          <p className={label}>{t("Служат", "Es dienen")}</p>
          <p className="mt-0.5 text-[14px] font-semibold">
            {lesson.serving.length > 0
              ? lesson.serving.join(", ")
              : t("Не назначены", "Nicht festgelegt")}
          </p>
        </div>

        <Absences lesson={lesson} />

        <div>
          <p className={label}>{t("Подростки видят", "Teens sehen")}</p>
          <p className="mt-0.5 text-[14px] font-semibold">
            {teenTitle || shortTitle(topic)}
            {!teenTitle && (
              <span className="ml-1.5 text-[11px] font-medium text-[#9a9585]">
                {t("(сокращено автоматически)", "(automatisch gekürzt)")}
              </span>
            )}
          </p>
        </div>

        {isAdmin && (
          <button
            type="button"
            onClick={() => setEditing((value) => !value)}
            className="flex h-10 w-full items-center justify-center gap-2 rounded-xl border border-[#e9e3d3] text-[13px] font-bold"
          >
            <Pencil size={14} />
            {t("Текст для подростков", "Text für Teens")}
            <ChevronDown size={14} className={editing ? "rotate-180" : ""} />
          </button>
        )}

        {editing && (
          <div className="space-y-2.5 rounded-2xl bg-[#faf8f3] p-3">
            <div>
              <p className={`${label} mb-1`}>
                {t("Короткое название", "Kurzer Titel")}
              </p>
              <input
                value={draft.title}
                onChange={(event) =>
                  setDraft({ ...draft, title: event.target.value })
                }
                placeholder={shortTitle(topic)}
                className={inputCls}
              />
            </div>
            <div>
              <p className={`${label} mb-1`}>
                {t("Описание или вопрос недели", "Beschreibung oder Frage der Woche")}
              </p>
              <textarea
                value={draft.text}
                onChange={(event) =>
                  setDraft({ ...draft, text: event.target.value })
                }
                rows={3}
                className={inputCls}
              />
            </div>
            <button
              type="button"
              disabled={saving}
              onClick={async () => {
                setSaving(true);
                const ok = await saveTexts(lesson, draft);
                setSaving(false);
                if (ok) setEditing(false);
              }}
              className="flex h-11 w-full items-center justify-center rounded-xl text-[14px] font-bold disabled:opacity-50"
              style={{ background: NAVY, color: YELLOW }}
            >
              {saving ? (
                <Loader2 size={16} className="animate-spin" />
              ) : (
                t("Сохранить", "Speichern")
              )}
            </button>
          </div>
        )}

        <div>
          <p className={`${label} mb-1`}>
            {t("Кто записался", "Wer sich eingetragen hat")}
          </p>

          {lesson.rsvp.length === 0 ? (
            <p className="text-[13px] text-[#8a8678]">
              {t("Пока никто.", "Noch niemand.")}
            </p>
          ) : (
            <ul className="divide-y divide-[#f0ebdc] rounded-2xl border border-[#f0ebdc]">
              {lesson.rsvp.map((row) => (
                <li key={row.id} className="flex items-center gap-3 px-3 py-2">
                  <span className="min-w-0 flex-1 truncate text-[14px] font-semibold">
                    {personName(row)}
                  </span>

                  {row.participant_id && (
                    <span className="shrink-0 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700">
                      {t("есть кабинет", "hat Cabinet")}
                    </span>
                  )}

                  {isAdmin && (
                    <button
                      type="button"
                      onClick={() => removeRsvp(lesson.id, row.id)}
                      aria-label={t("Удалить", "Löschen")}
                      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[#a1a4a0] active:bg-black/5"
                    >
                      <Trash2 size={14} />
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    );
  }

  /* ============================================================
   * RENDER
   * ============================================================ */

  const needCount = groups.need.length;

  const tabs: { id: Tab; text: string; dot?: boolean }[] = [
    { id: "lessons", text: t("Уроки", "Unterrichte"), dot: needCount > 0 },
    { id: "teens", text: t("Подростки", "Teens") },
    { id: "forteens", text: t("Для подростков", "Für Teens") },
    { id: "games", text: t("Игры", "Spiele") },
  ];

  return (
    <main className="min-h-screen bg-[#faf8f3] px-4 pb-28 pt-6 text-[#1b2431]">
      <div className="mx-auto max-w-[620px]">
        <button
          type="button"
          onClick={() => router.push("/")}
          className="mb-4 flex items-center gap-1.5 text-[13px] font-semibold text-[#6f6a5c]"
        >
          <ArrowLeft size={15} />
          {t("Назад", "Zurück")}
        </button>

        <p className={label}>{t("Для команды", "Für das Team")}</p>
        <h1 className="mt-1 text-[26px] font-extrabold tracking-[-0.02em]">
          {t("Кабинет подростков", "Teens-Cabinet")}
        </h1>

        <div className="mt-4 flex gap-1 rounded-2xl border border-[#e9e3d3] bg-white p-1">
          {tabs.map((entry) => (
            <button
              key={entry.id}
              type="button"
              onClick={() => setTab(entry.id)}
              className={`relative min-h-[44px] flex-1 rounded-xl px-1 py-1 text-[12px] font-bold leading-tight transition-colors sm:text-[13px] ${
                tab === entry.id ? "" : "text-[#8a8678]"
              }`}
              style={
                tab === entry.id ? { background: YELLOW, color: NAVY } : undefined
              }
            >
              {entry.text}
              {entry.dot && (
                <span className="absolute right-2 top-2 h-2.5 w-2.5 rounded-full bg-red-500 ring-2 ring-white" />
              )}
            </button>
          ))}
        </div>

        {tab === "games" ? (
          <GamesHub />
        ) : loading ? (
          <div className="mt-10 flex justify-center">
            <Loader2 size={22} className="animate-spin text-[#8a8678]" />
          </div>
        ) : failed || !data ? (
          <div className={`${card} mt-6 p-6 text-center text-sm text-[#6f6a5c]`}>
            {t(
              "Не удалось загрузить данные. Проверьте, что SQL для журнала выполнен, и войдите заново.",
              "Daten konnten nicht geladen werden. Wurde das SQL ausgeführt? Bitte erneut anmelden.",
            )}
          </div>
        ) : tab === "lessons" ? (
          <div className="mt-5 space-y-6">
            {groups.need.length > 0 && (
              <section>
                <p className="mb-2 text-[10px] font-bold uppercase tracking-[0.14em] text-red-600">
                  {t("Нужно отметить", "Zu markieren")}
                </p>
                <div className="space-y-3">
                  {groups.need.map((lesson) => (
                    <LessonCard key={lesson.id} lesson={lesson} />
                  ))}
                </div>
              </section>
            )}

            <section>
              <div className="mb-2 flex items-center justify-between">
                <p className={label}>{t("Ближайшие уроки", "Nächste Unterrichte")}</p>
                <button
                  type="button"
                  onClick={() => router.push("/schedule")}
                  className="text-[12px] font-bold text-[#9a6b00] underline"
                >
                  {t("Расписание", "Dienstplan")}
                </button>
              </div>

              {groups.upcoming.length === 0 ? (
                <div className="rounded-[22px] border border-dashed border-[#d9d3c1] bg-white px-5 py-8 text-center text-sm text-[#8a8678]">
                  {t(
                    "Ближайших уроков в расписании нет.",
                    "Keine kommenden Unterrichte im Plan.",
                  )}
                </div>
              ) : (
                <div className="space-y-3">
                  {groups.upcoming.map((lesson) => (
                    <LessonCard key={lesson.id} lesson={lesson} />
                  ))}
                </div>
              )}
            </section>

            {groups.past.length > 0 && (
              <section>
                <button
                  type="button"
                  onClick={() => setPastOpen((value) => !value)}
                  className="mb-2 flex w-full items-center justify-between"
                >
                  <span className={label}>
                    {t("Прошедшие уроки", "Vergangene Unterrichte")}
                  </span>
                  <ChevronDown
                    size={15}
                    className={`text-[#9a9585] transition-transform ${pastOpen ? "rotate-180" : ""}`}
                  />
                </button>

                {pastOpen && (
                  <div className="space-y-3">
                    {groups.past.map((lesson) => (
                      <LessonCard key={lesson.id} lesson={lesson} />
                    ))}
                  </div>
                )}
              </section>
            )}
          </div>
        ) : tab === "teens" ? (
          <div className="mt-5">
            <div className="mb-3 grid grid-cols-3 gap-2">
              {[
                [teens.length, t("в кабинете", "im Cabinet")],
                [summary.active7, t("за 7 дней", "in 7 Tagen")],
                [summary.avg, t("ср. было", "Ø da")],
              ].map(([value, text]) => (
                <div key={String(text)} className={`${card} px-3 py-3 text-center`}>
                  <div className="text-[22px] font-extrabold">{value}</div>
                  <div className="text-[11px] text-[#8a8678]">{text}</div>
                </div>
              ))}
            </div>

            <div className="relative mb-2">
              <Search
                size={15}
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#9a9585]"
              />
              <input
                value={teenSearch}
                onChange={(event) => setTeenSearch(event.target.value)}
                placeholder={t("Найти подростка...", "Teen suchen...")}
                className={`${inputCls} h-12 pl-9`}
              />
            </div>

            <div className="mb-3 flex gap-2">
              {(
                [
                  ["all", t("Все", "Alle")],
                  ["streak", t("В серии", "In Serie")],
                  ["idle", t("Давно не были", "Lange nicht da")],
                ] as [TeenFilter, string][]
              ).map(([id, text]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setTeenFilter(id)}
                  className={`h-9 rounded-full border px-4 text-[12px] font-bold ${
                    teenFilter === id
                      ? "border-[#1b2431] bg-[#1b2431] text-white"
                      : "border-[#e9e3d3] bg-white text-[#6f6a5c]"
                  }`}
                >
                  {text}
                </button>
              ))}
            </div>

            <section className={`${card} overflow-hidden`}>
              {!overview ? (
                <div className="flex justify-center py-10">
                  <Loader2 size={20} className="animate-spin text-[#8a8678]" />
                </div>
              ) : teenList.length === 0 ? (
                <div className="px-6 py-10 text-center text-sm text-[#8a8678]">
                  {teens.length === 0
                    ? t(
                        "Пока никто не зарегистрировался в кабинете.",
                        "Noch niemand hat sich registriert.",
                      )
                    : t("Никого не найдено", "Niemand gefunden")}
                </div>
              ) : (
                <ul className="divide-y divide-[#f0ebdc]">
                  {teenList.map((teen) => {
                    const lvl = levelOf(teen.stats.xp);

                    return (
                      <li key={teen.id} className="flex items-center">
                        <button
                          type="button"
                          onClick={() => {
                            setAwardOnOpen(false);
                            setOpenTeen(teen.id);
                          }}
                          className="flex min-w-0 flex-1 items-center gap-3 px-3 py-3 text-left active:bg-[#faf8f3]"
                        >
                          <Avatar teen={teen} size={42} />
                          <span className="min-w-0 flex-1">
                            <span className="flex items-center gap-2">
                              <span className="truncate text-[14px] font-semibold">
                                {fullName(teen)}
                              </span>
                              {teen.status === "blocked" && (
                                <span className="shrink-0 rounded-full bg-red-50 px-2 py-0.5 text-[10px] font-bold text-red-600">
                                  {t("закрыт", "gesperrt")}
                                </span>
                              )}
                            </span>
                            <span className="block truncate text-[12px] text-[#9a9585]">
                              {isRu ? lvl.current.ru : lvl.current.de}
                              {teen.no_shows > 0 &&
                                ` · ${t("не пришёл", "nicht gekommen")}: ${teen.no_shows}`}
                            </span>
                          </span>
                          <span
                            className={`inline-flex shrink-0 items-center gap-1 text-[13px] font-bold ${
                              teen.stats.alive ? "text-orange-500" : "text-[#d6d2c3]"
                            }`}
                          >
                            <Flame size={15} />
                            {teen.stats.streak}
                          </span>
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            setAwardOnOpen(true);
                            setOpenTeen(teen.id);
                          }}
                          aria-label={t("Выдать награду", "Auszeichnung vergeben")}
                          className="mr-3 flex h-10 w-10 shrink-0 items-center justify-center rounded-full"
                          style={{ background: "#fff3cf", color: "#8a6400" }}
                        >
                          <Gift size={17} />
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
          </div>
        ) : (
          <div className="mt-5">
            {/* что видят подростки */}
            <section>
              <p className={`${label} mb-2`}>{t("Что видят подростки", "Was Teens sehen")}</p>

              <div className="grid grid-cols-2 gap-2">
                {[
                  ["10:00 · Deutsch", "/t?service=10:00"],
                  ["12:30 · Русский", "/t?service=12:30"],
                ].map(([text, href]) => (
                  <button
                    key={href}
                    type="button"
                    onClick={() => router.push(href)}
                    className="flex h-14 items-center justify-center gap-2 rounded-2xl text-[14px] font-bold"
                    style={{ background: NAVY, color: YELLOW }}
                  >
                    <ExternalLink size={15} />
                    {text}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={copyLink}
                className="mt-2 flex h-11 w-full items-center justify-center gap-2 rounded-2xl border border-[#e9e3d3] bg-white text-[13px] font-bold"
              >
                {copied ? <Check size={15} /> : <Copy size={15} />}
                {copied
                  ? t("Ссылка скопирована", "Link kopiert")
                  : t("Скопировать ссылку для подростков", "Link für Teens kopieren")}
              </button>
            </section>

            {/* события */}
            <section className="mt-8">
              <div className="mb-2 flex items-center justify-between">
                <p className={label}>{t("События для подростков", "Termine für Teens")}</p>
                <button
                  type="button"
                  onClick={() => router.push("/calendar")}
                  className="flex items-center gap-1 text-[12px] font-bold text-[#9a6b00] underline"
                >
                  <CalendarDays size={12} />
                  {t("Календарь", "Kalender")}
                </button>
              </div>

              {!eventsLoaded ? (
                <div className="flex justify-center py-8">
                  <Loader2 size={20} className="animate-spin text-[#8a8678]" />
                </div>
              ) : events.length === 0 ? (
                <div className="rounded-[22px] border border-dashed border-[#d9d3c1] bg-white px-5 py-8 text-center text-sm text-[#8a8678]">
                  {t("Ближайших событий нет.", "Keine kommenden Termine.")}
                </div>
              ) : (
                <ul className={`${card} divide-y divide-[#f0ebdc] overflow-hidden`}>
                  {events.map((event) => (
                    <li key={event.id} className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-[14px] font-bold">{event.title}</p>
                          <p className="text-[12px] capitalize text-[#8a8678]">
                            {eventDate(event.start_at)}
                          </p>
                        </div>

                        {isAdmin && event.show_teens && (
                          <button
                            type="button"
                            onClick={() => notifyTeens(event)}
                            aria-label={t("Отправить уведомление", "Benachrichtigung senden")}
                            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#fff4d1] text-[#9a6b00]"
                          >
                            <Bell size={15} />
                          </button>
                        )}

                        <button
                          type="button"
                          disabled={!isAdmin}
                          onClick={() => toggleEvent(event)}
                          aria-label={t("Показывать подросткам", "Teens anzeigen")}
                          className={`relative h-7 w-12 shrink-0 rounded-full transition ${
                            event.show_teens ? "bg-[#1b2431]" : "bg-[#d6d2c3]"
                          } ${isAdmin ? "" : "opacity-60"}`}
                        >
                          <span
                            className={`absolute top-1 h-5 w-5 rounded-full bg-white shadow transition-all ${
                              event.show_teens ? "left-[26px]" : "left-1"
                            }`}
                          />
                        </button>
                      </div>

                      {event.show_teens && (
                        <div className="mt-2.5 flex items-center gap-2">
                          <span className="shrink-0 text-[11px] font-bold uppercase tracking-wide text-[#9a9585]">
                            {t("Форма", "Formular")}
                          </span>
                          <select
                            value={event.form_id ?? ""}
                            disabled={!isAdmin}
                            onChange={(e) => setEventForm(event, e.target.value)}
                            className="h-9 min-w-0 flex-1 rounded-xl border border-[#e4e2d9] bg-white px-2.5 text-[13px] outline-none"
                          >
                            <option value="">{t("Без формы", "Kein Formular")}</option>
                            {forms.map((item) => (
                              <option key={item.id} value={item.id}>
                                {isRu
                                  ? item.title_ru || item.title_de
                                  : item.title_de || item.title_ru}
                                {item.is_open
                                  ? ""
                                  : t(" (закрыта)", " (geschlossen)")}
                              </option>
                            ))}
                          </select>
                        </div>
                      )}
                    </li>
                  ))}
                </ul>
              )}

              <p className="mt-2 text-[12px] leading-5 text-[#8a8678]">
                {t(
                  "Включённое событие видят подростки. Колокольчик отправляет им уведомление вручную.",
                  "Eingeschaltete Termine sehen Teens. Die Glocke sendet ihnen manuell eine Benachrichtigung.",
                )}
              </p>
            </section>
          </div>
        )}
      </div>

      {openedTeen && (
        <TeenDetailSheet
          key={`${openedTeen.id}-${awardOnOpen}`}
          autoAward={awardOnOpen}
          teen={openedTeen}
          isRu={isRu}
          isAdmin={isAdmin}
          today={overview?.today ?? data?.today ?? ""}
          seasonTitle={
            overview?.season
              ? isRu
                ? overview.season.title_ru
                : overview.season.title_de
              : null
          }
          onClose={() => {
            setOpenTeen(null);
            setAwardOnOpen(false);
          }}
          onChanged={loadOverview}
        />
      )}
    </main>
  );
}