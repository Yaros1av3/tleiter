"use client";

import {
  ArrowLeft,
  ArrowUpDown,
  Check,
  Compass,
  Copy,
  Crown,
  Flame,
  Gift,
  Heart,
  KeyRound,
  Lock,
  Search,
  Shield,
  Sprout,
  Star,
  Trophy,
  Trash2,
  Unlock,
  UserCheck,
  Users,
  X,
  Zap,
  BookOpen,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";

import TeensJournal from "@/components/TeensJournal";

import { useLanguage } from "@/components/LanguageProvider";
import { useToast } from "@/components/ToastProvider";
import { bcCall } from "@/lib/bcAdminClient";
import { ACHIEVEMENTS, levelOf } from "@/lib/teensProgress";

/* ============================================================
 * TYPES
 * ============================================================ */

type Stats = {
  total: number;
  streak: number;
  best: number;
  alive: boolean;
  xp: number;
};

type Award = {
  id: number;
  title_de: string | null;
  title_ru: string | null;
  note: string | null;
  icon: string;
  given_by_name: string | null;
  created_at: string;
};

type Teen = {
  id: number;
  teen_id: number | null;
  first_name: string;
  last_name: string;
  nickname: string;
  avatar_url: string | null;
  status: "active" | "blocked";
  is_guest: boolean;
  lang: "de" | "ru";
  created_at: string;
  last_login_at: string | null;
  email: string;
  can_reset: boolean;
  mentor: string | null;
  service: string;
  attended: string[];
  lessonDates: string[];
  going: string[];
  rsvp_past: number;
  no_shows: number;
  awards: Award[];
  stats: Stats;
  bc: {
    points: number;
    days_done: number;
    rank: { ru: string; de: string } | null;
  } | null;
};

type Overview = {
  me: { isAdmin: boolean; memberId: number | null };
  today: string;
  season: { id: number; title_ru: string; title_de: string } | null;
  teensInBase: number;
  participants: Teen[];
  lessonsChart: { date: string; count: number; rsvp: number }[];
};

type Filter = "all" | "active7" | "streak" | "idle30" | "never" | "blocked";
type SortKey = "name" | "level" | "streak" | "total" | "login" | "joined";

const NAVY = "#1B2431";
const YELLOW = "#FFC93C";

const ICONS: Record<string, LucideIcon> = {
  sprout: Sprout,
  compass: Compass,
  book: BookOpen,
  shield: Shield,
  flame: Flame,
  star: Star,
  crown: Crown,
  zap: Zap,
  trophy: Trophy,
  heart: Heart,
};

const AWARD_ICONS = ["star", "heart", "trophy", "flame", "shield", "crown", "sprout", "zap"];

const DAY = 86400000;

/* ============================================================
 * HELPERS
 * ============================================================ */

function fullName(t: Teen) {
  return `${t.first_name} ${t.last_name}`.trim() || t.nickname;
}

function initials(t: Teen) {
  return (
    `${t.first_name[0] ?? ""}${t.last_name[0] ?? ""}`.toUpperCase() ||
    t.nickname.slice(0, 2).toUpperCase()
  );
}

function daysSince(iso: string | null) {
  if (!iso) return null;
  return Math.floor((Date.now() - new Date(iso).getTime()) / DAY);
}

function shortDate(date: string, ru: boolean) {
  return new Date(`${date}T12:00:00`).toLocaleDateString(
    ru ? "ru-RU" : "de-DE",
    { day: "2-digit", month: "2-digit" },
  );
}

function Avatar({ teen, size = 44 }: { teen: Teen; size?: number }) {
  if (teen.avatar_url) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={teen.avatar_url}
        alt=""
        width={size}
        height={size}
        loading="lazy"
        className="shrink-0 rounded-full object-cover"
        style={{ width: size, height: size }}
      />
    );
  }

  return (
    <div
      className="flex shrink-0 items-center justify-center rounded-full font-bold"
      style={{
        width: size,
        height: size,
        background: "#FFF3CF",
        color: "#8a6400",
        fontSize: size * 0.36,
      }}
    >
      {initials(teen)}
    </div>
  );
}

function Tile({
  icon,
  value,
  label,
  hint,
}: {
  icon: React.ReactNode;
  value: React.ReactNode;
  label: string;
  hint?: string;
}) {
  return (
    <div className="rounded-2xl border border-neutral-200 bg-white p-4 shadow-sm">
      <div
        className="mb-3 flex h-9 w-9 items-center justify-center rounded-xl"
        style={{ background: "#FFF3CF", color: "#8a6400" }}
      >
        {icon}
      </div>
      <div className="text-2xl font-bold tracking-tight">{value}</div>
      <div className="mt-0.5 text-xs font-medium text-neutral-500">{label}</div>
      {hint && <div className="mt-0.5 text-[11px] text-neutral-400">{hint}</div>}
    </div>
  );
}

/* ============================================================
 * PAGE
 * ============================================================ */

export default function TeensCabinetPage() {
  const { language } = useLanguage();
  const toast = useToast();
  const isRu = language === "ru";
  const t = (ru: string, de: string) => (isRu ? ru : de);

  const [data, setData] = useState<Overview | null>(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);

  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [sortKey, setSortKey] = useState<SortKey>("name");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("asc");

  const [openId, setOpenId] = useState<number | null>(null);
  const [confirmReset, setConfirmReset] = useState<Teen | null>(null);
  const [newPassword, setNewPassword] = useState<{
    teen: Teen;
    password: string;
  } | null>(null);
  const [confirmBlock, setConfirmBlock] = useState<Teen | null>(null);
  const [busy, setBusy] = useState(false);
  const [view, setView] = useState<"overview" | "journal">("overview");
  const [awardFor, setAwardFor] = useState<Teen | null>(null);
  const [awardForm, setAwardForm] = useState({
    title_ru: "",
    title_de: "",
    note: "",
    icon: "star",
  });

  async function load() {
    const { ok, data: result } = await bcCall<Overview>(
      "GET",
      "/api/teens-overview",
    );

    if (!ok || !result.participants) {
      setFailed(true);
    } else {
      setFailed(false);
      setData(result as Overview);
    }

    setLoading(false);
  }

  useEffect(() => {
    load();
  }, []);

  const isAdmin = data?.me.isAdmin ?? false;

  const teens = useMemo(
    () => (data?.participants ?? []).filter((teen) => !teen.is_guest),
    [data],
  );

  const guests = (data?.participants ?? []).length - teens.length;

  const summary = useMemo(() => {
    const active7 = teens.filter((teen) => {
      const d = daysSince(teen.last_login_at);
      return d !== null && d <= 7;
    }).length;

    const never = teens.filter((teen) => !teen.last_login_at).length;
    const inStreak = teens.filter((teen) => teen.stats.alive).length;
    const blocked = teens.filter((teen) => teen.status === "blocked").length;

    const chart = data?.lessonsChart ?? [];
    const lastFour = chart.slice(-4);
    const avg = lastFour.length
      ? Math.round(
          (lastFour.reduce((sum, item) => sum + item.count, 0) /
            lastFour.length) *
            10,
        ) / 10
      : 0;

    return { active7, never, inStreak, blocked, avg };
  }, [teens, data]);

  const list = useMemo(() => {
    const query = search.trim().toLocaleLowerCase();
    const direction = sortDir === "asc" ? 1 : -1;

    const filtered = teens.filter((teen) => {
      if (
        query &&
        !`${teen.first_name} ${teen.last_name} ${teen.nickname}`
          .toLocaleLowerCase()
          .includes(query)
      ) {
        return false;
      }

      const d = daysSince(teen.last_login_at);

      switch (filter) {
        case "active7":
          return d !== null && d <= 7;
        case "streak":
          return teen.stats.alive;
        case "idle30":
          return d !== null && d > 30;
        case "never":
          return d === null;
        case "blocked":
          return teen.status === "blocked";
        default:
          return true;
      }
    });

    return [...filtered].sort((a, b) => {
      let result = 0;

      switch (sortKey) {
        case "level":
          result = a.stats.xp - b.stats.xp;
          break;
        case "streak":
          result = a.stats.streak - b.stats.streak;
          break;
        case "total":
          result = a.stats.total - b.stats.total;
          break;
        case "login":
          result =
            (a.last_login_at ? Date.parse(a.last_login_at) : 0) -
            (b.last_login_at ? Date.parse(b.last_login_at) : 0);
          break;
        case "joined":
          result = Date.parse(a.created_at) - Date.parse(b.created_at);
          break;
        default:
          result = fullName(a).localeCompare(fullName(b), isRu ? "ru" : "de");
      }

      return result * direction;
    });
  }, [teens, search, filter, sortKey, sortDir, isRu]);

  const opened = teens.find((teen) => teen.id === openId) ?? null;

  function changeSort(key: SortKey) {
    if (key === sortKey) {
      setSortDir((value) => (value === "asc" ? "desc" : "asc"));
    } else {
      setSortKey(key);
      setSortDir(key === "name" ? "asc" : "desc");
    }
  }

  async function doReset(teen: Teen) {
    setBusy(true);

    const { ok, data: result } = await bcCall<{ password?: string }>(
      "POST",
      "/api/bc-admin",
      { action: "participant_reset_password", id: teen.id },
    );

    setBusy(false);
    setConfirmReset(null);

    if (!ok || !result.password) {
      toast.error(
        t(
          "Не удалось сбросить пароль. Это может сделать админ или ответственный служитель.",
          "Passwort konnte nicht zurückgesetzt werden. Das dürfen Admins und zuständige Mitarbeiter.",
        ),
      );
      return;
    }

    setNewPassword({ teen, password: result.password });
  }

  async function doBlock(teen: Teen) {
    setBusy(true);

    const status = teen.status === "blocked" ? "active" : "blocked";

    const { ok } = await bcCall("POST", "/api/bc-admin", {
      action: "participant_update",
      id: teen.id,
      status,
    });

    setBusy(false);
    setConfirmBlock(null);

    if (!ok) {
      toast.error(
        t("Не удалось изменить доступ.", "Zugang konnte nicht geändert werden."),
      );
      return;
    }

    toast.success(
      status === "blocked"
        ? t("Доступ закрыт.", "Zugang gesperrt.")
        : t("Доступ открыт.", "Zugang freigegeben."),
    );

    await load();
  }

  async function giveAward() {
    if (!awardFor) return;

    setBusy(true);

    const { ok } = await bcCall("POST", "/api/teens-awards", {
      action: "give",
      participant_id: awardFor.id,
      ...awardForm,
    });

    setBusy(false);

    if (!ok) {
      toast.error(t("Не удалось выдать награду.", "Auszeichnung konnte nicht vergeben werden."));
      return;
    }

    toast.success(t("Награда выдана.", "Auszeichnung vergeben."));
    setAwardFor(null);
    setAwardForm({ title_ru: "", title_de: "", note: "", icon: "star" });
    await load();
  }

  async function deleteAward(id: number) {
    const { ok } = await bcCall("POST", "/api/teens-awards", { action: "delete", id });

    if (!ok) {
      toast.error(
        t(
          "Удалить награду может админ или тот, кто её выдал.",
          "Löschen dürfen Admins oder wer sie vergeben hat.",
        ),
      );
      return;
    }

    await load();
  }

  async function copyPassword(password: string) {
    try {
      await navigator.clipboard.writeText(password);
      toast.success(t("Скопировано.", "Kopiert."));
    } catch {
      toast.info(t("Скопируйте вручную.", "Bitte manuell kopieren."));
    }
  }

  const filters: { id: Filter; label: string }[] = [
    { id: "all", label: t("Все", "Alle") },
    { id: "active7", label: t("Заходили за неделю", "Diese Woche aktiv") },
    { id: "streak", label: t("В серии", "In Serie") },
    { id: "idle30", label: t("Давно не заходили", "Lange inaktiv") },
    { id: "never", label: t("Ни разу не входили", "Nie angemeldet") },
    ...(summary.blocked > 0
      ? [{ id: "blocked" as Filter, label: t("Заблокированы", "Gesperrt") }]
      : []),
  ];

  const sorts: { id: SortKey; label: string }[] = [
    { id: "name", label: t("Имя", "Name") },
    { id: "level", label: t("Уровень", "Level") },
    { id: "streak", label: t("Серия", "Serie") },
    { id: "total", label: t("Уроков", "Unterrichte") },
    { id: "login", label: t("Вход", "Login") },
    { id: "joined", label: t("Регистрация", "Registriert") },
  ];

  const chartMax = Math.max(1, ...(data?.lessonsChart ?? []).map((c) => Math.max(c.count, c.rsvp)));

  function loginText(teen: Teen) {
    const d = daysSince(teen.last_login_at);

    if (d === null) return t("не входил", "nie angemeldet");
    if (d === 0) return t("сегодня", "heute");
    if (d === 1) return t("вчера", "gestern");

    return isRu ? `${d} дн. назад` : `vor ${d} Tagen`;
  }

  /* ============================================================
   * RENDER
   * ============================================================ */

  return (
    <div className="min-h-screen bg-[#FAF8F3] text-neutral-900">
      <main className="mx-auto w-full max-w-[1100px] px-3 pb-28 pt-3 sm:px-6 sm:pt-5">
        {/* HERO */}
        <section
          className="mb-4 overflow-hidden rounded-[26px] p-5 text-white shadow-[0_18px_50px_rgba(15,23,42,0.12)] sm:p-6"
          style={{ background: NAVY }}
        >
          <Link
            href="/"
            className="mb-3 inline-flex items-center gap-1.5 text-xs font-semibold text-white/60 hover:text-white"
          >
            <ArrowLeft size={14} />
            {t("Назад", "Zurück")}
          </Link>

          <div className="flex items-center gap-3">
            <div
              className="flex h-11 w-11 items-center justify-center rounded-2xl"
              style={{ background: YELLOW, color: NAVY }}
            >
              <Users size={20} strokeWidth={1.9} />
            </div>
            <div>
              <h1 className="text-2xl font-bold tracking-[-0.04em] sm:text-3xl">
                {t("Кабинет подростков", "Teens-Cabinet")}
              </h1>
              <p className="mt-1 text-sm text-white/60">
                {t(
                  "Кто зарегистрирован, как ходит на уроки и какие у него успехи",
                  "Wer registriert ist, wie oft er kommt und wie es läuft",
                )}
              </p>
            </div>
          </div>
        </section>

        <div className="mb-4 flex gap-1 rounded-2xl border border-neutral-200 bg-white p-1 shadow-sm">
          {(
            [
              ["overview", t("Обзор", "Übersicht")],
              ["journal", t("Журнал уроков", "Unterrichts-Journal")],
            ] as ["overview" | "journal", string][]
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setView(id)}
              className={`h-10 flex-1 rounded-xl px-3 text-sm font-semibold transition-colors ${
                view === id ? "text-[#1B2431]" : "text-neutral-500 hover:bg-neutral-50"
              }`}
              style={view === id ? { background: YELLOW } : undefined}
            >
              {label}
            </button>
          ))}
        </div>

        {view === "journal" ? (
          <TeensJournal isRu={isRu} onChanged={load} />
        ) : loading ? (
          <div className="flex min-h-[260px] items-center justify-center text-sm text-neutral-400">
            {t("Загрузка...", "Wird geladen...")}
          </div>
        ) : failed || !data ? (
          <div className="rounded-2xl border border-neutral-200 bg-white p-6 text-center text-sm text-neutral-600">
            {t(
              "Не удалось загрузить данные. Войдите в приложение заново и повторите.",
              "Daten konnten nicht geladen werden. Bitte neu anmelden und erneut versuchen.",
            )}
          </div>
        ) : (
          <>
            {/* TILES */}
            <section className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
              <Tile
                icon={<Users size={18} />}
                value={teens.length}
                label={t("Зарегистрировано", "Registriert")}
                hint={
                  data.teensInBase > 0
                    ? t(
                        `в базе подростков: ${data.teensInBase}`,
                        `in der Teens-Liste: ${data.teensInBase}`,
                      )
                    : undefined
                }
              />
              <Tile
                icon={<UserCheck size={18} />}
                value={summary.active7}
                label={t("Заходили за 7 дней", "In 7 Tagen aktiv")}
                hint={
                  summary.never > 0
                    ? t(
                        `ни разу не входили: ${summary.never}`,
                        `nie angemeldet: ${summary.never}`,
                      )
                    : undefined
                }
              />
              <Tile
                icon={<Flame size={18} />}
                value={summary.inStreak}
                label={t("Сейчас в серии", "Aktuell in Serie")}
              />
              <Tile
                icon={<Check size={18} />}
                value={summary.avg}
                label={t("Ср. был(о) на уроке", "Ø anwesend")}
                hint={t("за последние 4 урока", "der letzten 4 Unterrichte")}
              />
            </section>

            {/* CHART */}
            {data.lessonsChart.length > 0 && (
              <section className="mb-4 rounded-2xl border border-neutral-200 bg-white p-4 shadow-sm">
                <h2 className="mb-3 text-sm font-semibold">
                  {t(
                    "Сколько было на последних уроках",
                    "Anwesende bei den letzten Unterrichten",
                  )}
                </h2>
                <p className="-mt-2 mb-3 text-[11px] text-neutral-400">
                  {t(
                    "Жёлтым: отметил служитель. Серым: записались.",
                    "Gelb: vom Team markiert. Grau: angemeldet.",
                  )}
                </p>

                <div className="flex h-32 items-end gap-1.5 sm:gap-2">
                  {data.lessonsChart.map((item) => (
                    <div
                      key={item.date}
                      className="flex h-full min-w-0 flex-1 flex-col items-center justify-end"
                    >
                      <span className="mb-1 text-[11px] font-semibold text-neutral-600">
                        {item.count}
                      </span>
                      <div className="relative flex w-full flex-1 items-end">
                        <div
                          className="absolute bottom-0 w-full rounded-t-lg bg-neutral-200"
                          style={{
                            height: `${Math.max(3, (item.rsvp / chartMax) * 100)}%`,
                            transition: "height .6s ease",
                          }}
                        />
                        <div
                          className="relative w-full rounded-t-lg"
                          style={{
                            height: `${Math.max(3, (item.count / chartMax) * 100)}%`,
                            background: YELLOW,
                            transition: "height .6s ease",
                          }}
                        />
                      </div>
                      <span className="mt-1 text-[10px] text-neutral-400">
                        {shortDate(item.date, isRu)}
                      </span>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {/* SEARCH + FILTERS */}
            <section className="mb-3 space-y-2">
              <div className="relative">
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

              <div className="flex gap-2 overflow-x-auto pb-0.5">
                {filters.map((entry) => (
                  <button
                    key={entry.id}
                    type="button"
                    onClick={() => setFilter(entry.id)}
                    className={`h-9 shrink-0 rounded-full border px-3 text-xs font-semibold transition-colors ${
                      filter === entry.id
                        ? "border-[#1B2431] bg-[#1B2431] text-white"
                        : "border-neutral-200 bg-white text-neutral-600 hover:bg-neutral-50"
                    }`}
                  >
                    {entry.label}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-1 overflow-x-auto pb-0.5">
                <ArrowUpDown size={14} className="shrink-0 text-neutral-400" />
                {sorts.map((entry) => (
                  <button
                    key={entry.id}
                    type="button"
                    onClick={() => changeSort(entry.id)}
                    className={`h-9 shrink-0 rounded-full px-3 text-xs font-semibold transition-colors ${
                      sortKey === entry.id
                        ? "bg-neutral-200 text-neutral-900"
                        : "text-neutral-500 hover:bg-neutral-100"
                    }`}
                  >
                    {entry.label}
                    {sortKey === entry.id ? (sortDir === "asc" ? " ↑" : " ↓") : ""}
                  </button>
                ))}
              </div>
            </section>

            {/* LIST */}
            <section className="overflow-hidden rounded-[26px] border border-neutral-200 bg-white shadow-[0_8px_30px_rgba(15,23,42,0.05)]">
              {list.length === 0 ? (
                <div className="flex min-h-[200px] items-center justify-center px-6 text-center text-sm text-neutral-500">
                  {teens.length === 0
                    ? t(
                        "Пока никто не зарегистрировался в кабинете.",
                        "Noch niemand hat sich registriert.",
                      )
                    : t("Никого не найдено", "Niemand gefunden")}
                </div>
              ) : (
                <div className="divide-y divide-neutral-100">
                  {list.map((teen) => {
                    const lvl = levelOf(teen.stats.xp);

                    return (
                      <button
                        key={teen.id}
                        type="button"
                        onClick={() => setOpenId(teen.id)}
                        className="flex w-full items-center gap-3 px-3 py-3 text-left transition-colors hover:bg-[#FAF8F3] sm:px-5"
                      >
                        <Avatar teen={teen} />

                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2">
                            <span className="truncate text-[15px] font-semibold">
                              {fullName(teen)}
                            </span>
                            {teen.status === "blocked" && (
                              <span className="shrink-0 rounded-full bg-red-50 px-2 py-0.5 text-[10px] font-semibold text-red-600">
                                {t("закрыт доступ", "gesperrt")}
                              </span>
                            )}
                          </div>
                          <div className="mt-0.5 truncate text-xs text-neutral-400">
                            {isRu ? lvl.current.ru : lvl.current.de}
                            {" · "}
                            {t("вход", "Login")}: {loginText(teen)}
                          </div>
                        </div>

                        <div className="flex shrink-0 items-center gap-3 text-xs">
                          <span
                            className={`inline-flex items-center gap-1 font-semibold ${
                              teen.stats.alive
                                ? "text-orange-500"
                                : "text-neutral-300"
                            }`}
                          >
                            <Flame size={15} />
                            {teen.stats.streak}
                          </span>
                          <span className="hidden w-16 text-right text-neutral-500 sm:block">
                            {teen.stats.total} {t("ур.", "Unt.")}
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </section>

            <p className="mt-3 text-center text-[11px] text-neutral-400">
              {t(
                "Серия и уровни считаются только по отметкам служителей «был на уроке» (вкладка «Журнал уроков»).",
                "Serie und Level zählen nur nach den Markierungen des Teams (Reiter „Unterrichts-Journal“).",
              )}
              {guests > 0 &&
                ` ${t(`Гостей без привязки: ${guests}.`, `Gäste: ${guests}.`)}`}
            </p>
          </>
        )}
      </main>

      {/* DETAIL SHEET */}
      {opened && (
        <div
          className="fixed inset-0 z-[100] flex items-end justify-center bg-black/40 p-0 backdrop-blur-sm sm:items-center sm:p-4"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setOpenId(null);
          }}
        >
          <div className="max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-t-[28px] bg-white shadow-2xl sm:rounded-2xl">
            <DetailBody
              teen={opened}
              isRu={isRu}
              isAdmin={isAdmin}
              today={data?.today ?? ""}
              seasonTitle={
                data?.season
                  ? isRu
                    ? data.season.title_ru
                    : data.season.title_de
                  : null
              }
              onClose={() => setOpenId(null)}
              onReset={() => setConfirmReset(opened)}
              onBlock={() => setConfirmBlock(opened)}
              onAward={() => setAwardFor(opened)}
              onDeleteAward={deleteAward}
            />
          </div>
        </div>
      )}

      {/* GIVE AWARD */}
      {awardFor && (
        <Dialog onClose={() => !busy && setAwardFor(null)}>
          <div className="p-5">
            <h2 className="font-semibold">
              {t("Награда для", "Auszeichnung für")} {fullName(awardFor)}
            </h2>

            <div className="mt-4 space-y-3">
              <input
                value={awardForm.title_ru}
                onChange={(event) =>
                  setAwardForm((previous) => ({ ...previous, title_ru: event.target.value }))
                }
                placeholder={t("Название (RU), например «Помог на служении»", "Titel (RU)")}
                maxLength={80}
                className="h-11 w-full rounded-xl border border-neutral-200 px-3 text-sm outline-none focus:border-[#FFC93C]"
              />
              <input
                value={awardForm.title_de}
                onChange={(event) =>
                  setAwardForm((previous) => ({ ...previous, title_de: event.target.value }))
                }
                placeholder={t("Название (DE), можно пропустить", "Titel (DE), z. B. „Hat beim Dienst geholfen“")}
                maxLength={80}
                className="h-11 w-full rounded-xl border border-neutral-200 px-3 text-sm outline-none focus:border-[#FFC93C]"
              />
              <input
                value={awardForm.note}
                onChange={(event) =>
                  setAwardForm((previous) => ({ ...previous, note: event.target.value }))
                }
                placeholder={t("Пояснение (необязательно)", "Hinweis (optional)")}
                maxLength={300}
                className="h-11 w-full rounded-xl border border-neutral-200 px-3 text-sm outline-none focus:border-[#FFC93C]"
              />

              <div className="flex flex-wrap gap-2">
                {AWARD_ICONS.map((key) => {
                  const Icon = ICONS[key] ?? Star;
                  const active = awardForm.icon === key;

                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setAwardForm((previous) => ({ ...previous, icon: key }))}
                      className={`flex h-10 w-10 items-center justify-center rounded-xl border transition-colors ${
                        active
                          ? "border-[#1B2431] bg-[#1B2431] text-[#FFC93C]"
                          : "border-neutral-200 text-neutral-500 hover:bg-neutral-50"
                      }`}
                    >
                      <Icon size={18} />
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
          <div className="flex justify-end gap-2 border-t border-neutral-200 bg-neutral-50 px-5 py-4">
            <button
              type="button"
              onClick={() => setAwardFor(null)}
              disabled={busy}
              className="h-11 rounded-xl px-4 text-sm text-neutral-500"
            >
              {t("Отмена", "Abbrechen")}
            </button>
            <button
              type="button"
              onClick={giveAward}
              disabled={busy || (!awardForm.title_ru.trim() && !awardForm.title_de.trim())}
              className="h-11 rounded-xl px-5 text-sm font-semibold disabled:opacity-40"
              style={{ background: YELLOW, color: NAVY }}
            >
              {busy ? "..." : t("Выдать", "Vergeben")}
            </button>
          </div>
        </Dialog>
      )}

      {/* CONFIRM RESET */}
      {confirmReset && (
        <Dialog onClose={() => !busy && setConfirmReset(null)}>
          <div className="flex gap-3 p-5">
            <div
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl"
              style={{ background: "#FFF3CF", color: "#8a6400" }}
            >
              <KeyRound size={18} />
            </div>
            <div>
              <h2 className="font-semibold">
                {t("Сбросить пароль?", "Passwort zurücksetzen?")}
              </h2>
              <p className="mt-1 text-sm text-neutral-500">
                {t(
                  "Создадим новый пароль для",
                  "Wir erzeugen ein neues Passwort für",
                )}{" "}
                <b>{fullName(confirmReset)}</b>.{" "}
                {t(
                  "Старый перестанет работать. Новый пароль покажем один раз.",
                  "Das alte funktioniert nicht mehr. Das neue wird nur einmal angezeigt.",
                )}
              </p>
            </div>
          </div>
          <div className="flex justify-end gap-2 px-5 pb-5">
            <button
              type="button"
              onClick={() => setConfirmReset(null)}
              disabled={busy}
              className="h-11 rounded-xl px-4 text-sm text-neutral-500"
            >
              {t("Отмена", "Abbrechen")}
            </button>
            <button
              type="button"
              onClick={() => doReset(confirmReset)}
              disabled={busy}
              className="h-11 rounded-xl px-5 text-sm font-semibold disabled:opacity-40"
              style={{ background: YELLOW, color: NAVY }}
            >
              {busy ? "..." : t("Сбросить", "Zurücksetzen")}
            </button>
          </div>
        </Dialog>
      )}

      {/* NEW PASSWORD */}
      {newPassword && (
        <Dialog onClose={() => setNewPassword(null)}>
          <div className="p-5">
            <h2 className="font-semibold">
              {t("Новый пароль", "Neues Passwort")}
            </h2>
            <p className="mt-1 text-sm text-neutral-500">
              {fullName(newPassword.teen)}.{" "}
              {t(
                "Передайте его подростку. После закрытия окна пароль больше не показывается.",
                "Gib es dem Teen weiter. Nach dem Schließen wird es nicht mehr angezeigt.",
              )}
            </p>

            <div className="mt-4 flex items-center gap-2 rounded-xl bg-[#FAF8F3] px-4 py-3">
              <code className="flex-1 select-all text-lg font-bold tracking-wider">
                {newPassword.password}
              </code>
              <button
                type="button"
                onClick={() => copyPassword(newPassword.password)}
                className="flex h-10 w-10 items-center justify-center rounded-xl bg-white text-neutral-600 shadow-sm"
                aria-label="copy"
              >
                <Copy size={16} />
              </button>
            </div>

            {newPassword.teen.email && (
              <p className="mt-3 text-xs text-neutral-400">
                {t("Вход по почте", "Login mit E-Mail")}: {newPassword.teen.email}
              </p>
            )}
          </div>
          <div className="flex justify-end border-t border-neutral-200 bg-neutral-50 px-5 py-4">
            <button
              type="button"
              onClick={() => setNewPassword(null)}
              className="h-11 rounded-xl px-5 text-sm font-semibold"
              style={{ background: YELLOW, color: NAVY }}
            >
              {t("Готово", "Fertig")}
            </button>
          </div>
        </Dialog>
      )}

      {/* CONFIRM BLOCK */}
      {confirmBlock && (
        <Dialog onClose={() => !busy && setConfirmBlock(null)}>
          <div className="flex gap-3 p-5">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-red-50 text-red-600">
              {confirmBlock.status === "blocked" ? (
                <Unlock size={18} />
              ) : (
                <Lock size={18} />
              )}
            </div>
            <div>
              <h2 className="font-semibold">
                {confirmBlock.status === "blocked"
                  ? t("Открыть доступ?", "Zugang freigeben?")
                  : t("Закрыть доступ?", "Zugang sperren?")}
              </h2>
              <p className="mt-1 text-sm text-neutral-500">
                <b>{fullName(confirmBlock)}</b>{" "}
                {confirmBlock.status === "blocked"
                  ? t(
                      "снова сможет входить в свой кабинет.",
                      "kann sich wieder anmelden.",
                    )
                  : t(
                      "больше не сможет войти в кабинет, действующий вход тоже перестанет работать. Данные сохранятся.",
                      "kann sich nicht mehr anmelden, auch die aktuelle Sitzung endet. Die Daten bleiben erhalten.",
                    )}
              </p>
            </div>
          </div>
          <div className="flex justify-end gap-2 px-5 pb-5">
            <button
              type="button"
              onClick={() => setConfirmBlock(null)}
              disabled={busy}
              className="h-11 rounded-xl px-4 text-sm text-neutral-500"
            >
              {t("Отмена", "Abbrechen")}
            </button>
            <button
              type="button"
              onClick={() => doBlock(confirmBlock)}
              disabled={busy}
              className={`h-11 rounded-xl px-5 text-sm font-semibold disabled:opacity-40 ${
                confirmBlock.status === "blocked"
                  ? ""
                  : "bg-red-600 text-white"
              }`}
              style={
                confirmBlock.status === "blocked"
                  ? { background: YELLOW, color: NAVY }
                  : undefined
              }
            >
              {busy
                ? "..."
                : confirmBlock.status === "blocked"
                  ? t("Открыть", "Freigeben")
                  : t("Закрыть", "Sperren")}
            </button>
          </div>
        </Dialog>
      )}
    </div>
  );
}

/* ============================================================
 * PIECES
 * ============================================================ */

function Dialog({
  children,
  onClose,
}: {
  children: React.ReactNode;
  onClose: () => void;
}) {
  return (
    <div
      className="fixed inset-0 z-[120] flex items-center justify-center bg-black/40 p-4 backdrop-blur-sm"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-md overflow-hidden rounded-2xl bg-white shadow-2xl">
        {children}
      </div>
    </div>
  );
}

function DetailBody({
  teen,
  isRu,
  isAdmin,
  today,
  seasonTitle,
  onClose,
  onReset,
  onBlock,
  onAward,
  onDeleteAward,
}: {
  teen: Teen;
  isRu: boolean;
  isAdmin: boolean;
  today: string;
  seasonTitle: string | null;
  onClose: () => void;
  onReset: () => void;
  onBlock: () => void;
  onAward: () => void;
  onDeleteAward: (id: number) => void;
}) {
  const t = (ru: string, de: string) => (isRu ? ru : de);
  const lvl = levelOf(teen.stats.xp);
  const LevelIcon = ICONS[lvl.current.icon] ?? Star;

  const attendedSet = new Set(teen.attended);
  const recent = teen.lessonDates.slice(-12);
  const doneCount = ACHIEVEMENTS.filter((a) => a.done(teen.stats)).length;

  const d = daysSince(teen.last_login_at);
  const lastLogin =
    d === null
      ? t("ни разу не входил", "noch nie angemeldet")
      : new Date(teen.last_login_at as string).toLocaleDateString(
          isRu ? "ru-RU" : "de-DE",
          { day: "2-digit", month: "2-digit", year: "numeric" },
        );

  const nextGoing = teen.going.filter((date) => date >= today)[0] ?? null;

  return (
    <>
      <div className="flex items-start gap-3 border-b border-neutral-200 px-5 py-4">
        <Avatar teen={teen} size={52} />

        <div className="min-w-0 flex-1">
          <h2 className="truncate text-lg font-bold">{fullName(teen)}</h2>
          <p className="truncate text-xs text-neutral-400">
            {teen.nickname}
            {teen.email ? ` · ${teen.email}` : ""}
          </p>
          {teen.status === "blocked" && (
            <span className="mt-1 inline-block rounded-full bg-red-50 px-2 py-0.5 text-[10px] font-semibold text-red-600">
              {t("доступ закрыт", "Zugang gesperrt")}
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={onClose}
          className="flex h-9 w-9 items-center justify-center rounded-xl text-neutral-400 hover:bg-neutral-100"
        >
          <X size={17} />
        </button>
      </div>

      <div className="space-y-5 p-5">
        {/* level */}
        <div className="flex items-center gap-4 rounded-2xl bg-[#FAF8F3] p-4">
          <div
            className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl"
            style={{ background: NAVY, color: YELLOW }}
          >
            <LevelIcon size={26} strokeWidth={1.8} />
          </div>

          <div className="min-w-0 flex-1">
            <div className="text-sm font-bold">
              {isRu ? lvl.current.ru : lvl.current.de}
              <span className="ml-2 text-xs font-medium text-neutral-400">
                {teen.stats.xp} XP
              </span>
            </div>

            <div className="mt-2 h-2 overflow-hidden rounded-full bg-white">
              <div
                className="h-full rounded-full"
                style={{
                  width: `${Math.round(lvl.progress * 100)}%`,
                  background: YELLOW,
                  transition: "width .6s ease",
                }}
              />
            </div>

            <div className="mt-1 text-[11px] text-neutral-400">
              {lvl.next
                ? `${t("до", "bis")} «${isRu ? lvl.next.ru : lvl.next.de}»: ${
                    lvl.next.xp - teen.stats.xp
                  } XP`
                : t("высший уровень", "höchstes Level")}
            </div>
          </div>
        </div>

        {/* numbers */}
        <div className="grid grid-cols-3 gap-2 text-center">
          {[
            [teen.stats.total, t("уроков", "Unterrichte")],
            [teen.stats.streak, t("серия", "Serie")],
            [teen.stats.best, t("лучшая серия", "beste Serie")],
          ].map(([value, label]) => (
            <div
              key={String(label)}
              className="rounded-xl border border-neutral-200 py-3"
            >
              <div className="text-xl font-bold">{value}</div>
              <div className="text-[11px] text-neutral-500">{label}</div>
            </div>
          ))}
        </div>

        {/* attendance */}
        <div>
          <h3 className="mb-2 text-sm font-semibold">
            {t("Последние уроки", "Letzte Unterrichte")}
          </h3>

          {recent.length === 0 ? (
            <p className="text-xs text-neutral-400">
              {t("Уроков пока не было.", "Noch keine Unterrichte.")}
            </p>
          ) : (
            <div className="flex flex-wrap gap-1.5">
              {recent.map((date) => {
                const was = attendedSet.has(date);

                return (
                  <div
                    key={date}
                    title={date}
                    className={`flex h-9 min-w-[46px] items-center justify-center rounded-lg px-1 text-[11px] font-semibold ${
                      was
                        ? "text-[#1B2431]"
                        : "border border-neutral-200 text-neutral-300"
                    }`}
                    style={was ? { background: YELLOW } : undefined}
                  >
                    {shortDate(date, isRu)}
                  </div>
                );
              })}
            </div>
          )}

          {nextGoing && (
            <p className="mt-2 text-xs text-neutral-500">
              {t("Записан на ближайший урок", "Angemeldet zum nächsten Unterricht")}:{" "}
              {shortDate(nextGoing, isRu)}
            </p>
          )}
        </div>

        {/* achievements */}
        <div>
          <h3 className="mb-2 text-sm font-semibold">
            {t("Достижения", "Erfolge")}{" "}
            <span className="font-normal text-neutral-400">
              {doneCount}/{ACHIEVEMENTS.length}
            </span>
          </h3>

          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {ACHIEVEMENTS.map((achievement) => {
              const done = achievement.done(teen.stats);
              const Icon = ICONS[achievement.icon] ?? Star;

              return (
                <div
                  key={achievement.id}
                  className={`rounded-xl border p-2.5 text-center ${
                    done
                      ? "border-[#FFC93C] bg-[#FFF8E1]"
                      : "border-neutral-200 opacity-50"
                  }`}
                >
                  <div
                    className={`mx-auto mb-1.5 flex h-9 w-9 items-center justify-center rounded-full ${
                      done ? "" : "bg-neutral-100 text-neutral-400"
                    }`}
                    style={done ? { background: NAVY, color: YELLOW } : undefined}
                  >
                    <Icon size={17} />
                  </div>
                  <div className="text-[11px] font-semibold leading-tight">
                    {isRu ? achievement.ru : achievement.de}
                  </div>
                  <div className="mt-0.5 text-[10px] leading-tight text-neutral-400">
                    {isRu ? achievement.hintRu : achievement.hintDe}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {teen.rsvp_past > 0 && (
          <p className="rounded-xl bg-[#FAF8F3] px-3 py-2 text-xs text-neutral-600">
            {t("Записывался на уроки", "Zu Unterrichten angemeldet")}:{" "}
            <b>{teen.rsvp_past}</b>
            {" · "}
            {t("не пришёл", "nicht gekommen")}: <b>{teen.no_shows}</b>
          </p>
        )}

        {/* awards */}
        <div>
          <div className="mb-2 flex items-center justify-between">
            <h3 className="text-sm font-semibold">
              {t("Награды от служителей", "Auszeichnungen vom Team")}
            </h3>
            <button
              type="button"
              onClick={onAward}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl px-3 text-xs font-semibold"
              style={{ background: YELLOW, color: NAVY }}
            >
              <Gift size={14} />
              {t("Выдать", "Vergeben")}
            </button>
          </div>

          {teen.awards.length === 0 ? (
            <p className="text-xs text-neutral-400">
              {t("Пока нет.", "Noch keine.")}
            </p>
          ) : (
            <div className="space-y-2">
              {teen.awards.map((award) => {
                const AwardIcon = ICONS[award.icon] ?? Star;

                return (
                  <div
                    key={award.id}
                    className="flex items-start gap-3 rounded-xl border border-[#FFC93C] bg-[#FFF8E1] p-3"
                  >
                    <span
                      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full"
                      style={{ background: NAVY, color: YELLOW }}
                    >
                      <AwardIcon size={17} />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="text-sm font-semibold">
                        {isRu
                          ? award.title_ru || award.title_de
                          : award.title_de || award.title_ru}
                      </div>
                      {award.note && (
                        <div className="text-xs text-neutral-600">{award.note}</div>
                      )}
                      <div className="mt-0.5 text-[11px] text-neutral-400">
                        {new Date(award.created_at).toLocaleDateString(
                          isRu ? "ru-RU" : "de-DE",
                        )}
                        {award.given_by_name ? ` · ${award.given_by_name}` : ""}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onDeleteAward(award.id)}
                      aria-label="delete"
                      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-neutral-400 hover:bg-white hover:text-red-600"
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* bible challenge */}
        {teen.bc && (
          <div className="rounded-2xl border border-neutral-200 p-4">
            <h3 className="text-sm font-semibold">Bibel-Challenge</h3>
            {seasonTitle && (
              <p className="text-[11px] text-neutral-400">{seasonTitle}</p>
            )}
            <div className="mt-2 flex items-center gap-4 text-sm">
              <span>
                <b>{teen.bc.points}</b> {t("баллов", "Punkte")}
              </span>
              <span>
                <b>{teen.bc.days_done}</b> {t("дней", "Tage")}
              </span>
              {teen.bc.rank && (
                <span className="rounded-full bg-[#FFF3CF] px-2.5 py-0.5 text-xs font-semibold text-[#8a6400]">
                  {isRu ? teen.bc.rank.ru : teen.bc.rank.de}
                </span>
              )}
            </div>
          </div>
        )}

        {/* info */}
        <dl className="space-y-1.5 text-xs">
          {[
            [
              t("Регистрация", "Registriert"),
              new Date(teen.created_at).toLocaleDateString(
                isRu ? "ru-RU" : "de-DE",
              ),
            ],
            [t("Последний вход", "Letzter Login"), lastLogin],
            [t("Служение", "Gottesdienst"), teen.service],
            [t("Ответственный", "Zuständig"), teen.mentor ?? "—"],
            [t("Язык", "Sprache"), teen.lang === "ru" ? "Русский" : "Deutsch"],
          ].map(([label, value]) => (
            <div key={String(label)} className="flex justify-between gap-4">
              <dt className="text-neutral-400">{label}</dt>
              <dd className="text-right font-medium text-neutral-700">
                {value}
              </dd>
            </div>
          ))}
        </dl>
      </div>

      {(teen.can_reset || isAdmin) && (
        <div className="flex flex-wrap justify-end gap-2 border-t border-neutral-200 bg-neutral-50 px-5 py-4">
          {teen.can_reset && (
            <button
              type="button"
              onClick={onReset}
              className="inline-flex h-11 items-center gap-2 rounded-xl border border-neutral-200 bg-white px-4 text-sm font-semibold text-neutral-800"
            >
              <KeyRound size={16} />
              {t("Сбросить пароль", "Passwort zurücksetzen")}
            </button>
          )}

          {isAdmin && (
            <button
              type="button"
              onClick={onBlock}
              className={`inline-flex h-11 items-center gap-2 rounded-xl px-4 text-sm font-semibold ${
                teen.status === "blocked"
                  ? ""
                  : "border border-red-200 bg-white text-red-600"
              }`}
              style={
                teen.status === "blocked"
                  ? { background: YELLOW, color: NAVY }
                  : undefined
              }
            >
              {teen.status === "blocked" ? (
                <Unlock size={16} />
              ) : (
                <Lock size={16} />
              )}
              {teen.status === "blocked"
                ? t("Открыть доступ", "Zugang freigeben")
                : t("Закрыть доступ", "Zugang sperren")}
            </button>
          )}
        </div>
      )}
    </>
  );
}