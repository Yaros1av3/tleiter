"use client";

import Image from "next/image";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import {
  ArrowRight,
  BriefcaseBusiness,
  BookOpen,
  Bus,
  Cake,
  CalendarCheck,
  ChevronRight,
  CalendarDays,
  CalendarRange,
  Check,
  ChevronDown,
  ChevronUp,
  Clock3,
  FileText,
  Lightbulb,
  Tent,
  ListChecks,
  ClipboardList,
  MapPin,
  Users,
  UserRound,
  ArrowUpDown,
  Gamepad2,
  X,
} from "lucide-react";
import { useRouter } from "next/navigation";

import { supabase } from "@/lib/supabase";
import { translations } from "@/lib/translations";
import { useAvailabilityReminder } from "@/lib/useAvailabilityReminder";
import { useTripsReminder } from "@/lib/useTripsReminder";
import Avatar from "@/components/Avatar";
import { useIdeasUnread } from "@/lib/useIdeasUnread";
import { useWorkUnread } from "@/lib/useWorkUnread";
import { useMyWorkTasks } from "@/lib/useMyWorkTasks";
import CancelServiceButton, { useMyMember } from "@/components/CancelServiceButton";
import { useMyTeenBirthdays } from "@/lib/useMyTeenBirthdays";
import { shortDays } from "@/lib/birthdays";
import { useReplacementRequests } from "@/lib/useReplacementRequests";
import { normalizeServiceTime } from "@/lib/services";
import { getVerseOfTheDay } from "@/lib/verses";
import ReminderDot from "@/components/ReminderDot";
import InstallBanner from "@/components/InstallBanner";
import WhatsNew from "@/components/WhatsNew";
import TodayCard from "@/components/TodayCard";
import { useLanguage } from "@/components/LanguageProvider";

type WorkProject = {
  id: number;
  title: string;
  description: string | null;
  status: "planned" | "active" | "completed" | "archived";
  start_date: string | null;
  end_date: string | null;
};

type WorkItem = {
  id: number;
  project_id: number;
  title: string;
  status: "open" | "in_progress" | "completed";
  priority: "low" | "normal" | "high" | "urgent";
  deadline: string | null;
};

type ScheduleEntry = {
  id: number;
  schedule_date: string;
  service_time: "10:00" | "12:30";
  entry_type: "lesson" | "event";
  title_de: string | null;
  title_ru: string | null;
  bible_text: string | null;
  series: string | null;
  notes: string | null;
  material_id: number | null;
};

type NextTrip = {
  id: number;
  title: string;
  start_date: string | null;
  end_date: string | null;
  location: string | null;
};

type TeamMember = {
  id: number;
  first_name: string;
  last_name: string;
  position: string;
  status: "active" | "inactive";
  avatar_url?: string | null;
};

type ScheduleMember = {
  schedule_entry_id: number;
  team_member_id: number;
};

type Teen = {
  id: number;
  first_name: string;
  last_name: string;
  birth_date: string;
  is_active: boolean;
};

type BirthdayCelebration = {
  id: number;
  teen_id: number;
  birthday_year: number;
  celebration_date: string;
  celebrated: boolean;
};

function parseLocalDate(date: string) {
  return new Date(`${date}T00:00:00`);
}

function dateToString(date: Date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
}

function getPreviousSunday(date: Date) {
  const result = new Date(date);
  const day = result.getDay();
  const daysBack = day === 0 ? 0 : day;

  result.setDate(result.getDate() - daysBack);
  return result;
}

function getNextSunday(date: Date) {
  const result = new Date(date);
  const day = result.getDay();
  const daysForward = day === 0 ? 0 : 7 - day;

  result.setDate(result.getDate() + daysForward);
  return result;
}

function getBirthdayDateForYear(
  birthDate: string,
  year: number,
) {
  const original = parseLocalDate(birthDate);
  const month = original.getMonth();
  const day = original.getDate();

  if (month === 1 && day === 29) {
    const isLeapYear =
      year % 4 === 0 &&
      (year % 100 !== 0 || year % 400 === 0);

    return new Date(
      year,
      1,
      isLeapYear ? 29 : 28,
    );
  }

  return new Date(year, month, day);
}

function getBirthdayCelebrationCandidate(
  birthDate: string,
  today: Date,
) {
  const previousSunday = getPreviousSunday(today);
  const nextSunday = getNextSunday(today);
  const isSunday = today.getDay() === 0;

  const birthday = getBirthdayDateForYear(
    birthDate,
    today.getFullYear(),
  );

  const isInWindow = isSunday
    ? birthday >= previousSunday && birthday <= nextSunday
    : birthday > previousSunday && birthday <= nextSunday;

  return isInWindow ? dateToString(nextSunday) : null;
}

function formatDate(
  date: string,
  language: "de" | "ru",
  options: Intl.DateTimeFormatOptions,
) {
  return new Date(`${date}T00:00:00`).toLocaleDateString(
    language === "de" ? "de-DE" : "ru-RU",
    options,
  );
}

function formatProjectPeriod(
  startDate: string | null,
  endDate: string | null,
  language: "de" | "ru",
) {
  if (!startDate && !endDate) {
    return language === "de"
      ? "Kein Zeitraum festgelegt"
      : "Период не указан";
  }

  if (startDate && endDate) {
    return `${formatDate(startDate, language, {
      day: "2-digit",
      month: "short",
    })} – ${formatDate(endDate, language, {
      day: "2-digit",
      month: "short",
    })}`;
  }

  if (startDate) {
    return language === "de"
      ? `Ab ${formatDate(startDate, language, {
          day: "2-digit",
          month: "short",
        })}`
      : `С ${formatDate(startDate, language, {
          day: "2-digit",
          month: "short",
        })}`;
  }

  return language === "de"
    ? `Bis ${formatDate(endDate!, language, {
        day: "2-digit",
        month: "short",
      })}`
    : `До ${formatDate(endDate!, language, {
        day: "2-digit",
        month: "short",
      })}`;
}

export default function Home() {
  const router = useRouter();
  const { language } = useLanguage();
  const reminder = useAvailabilityReminder();
  const tripsReminder = useTripsReminder();
  const ideas = useIdeasUnread();
  const workNew = useWorkUnread();
  const myTasks = useMyWorkTasks();
  const myService = useMyMember();
  const myTeenBirthdays = useMyTeenBirthdays();
  const [pendingMarks, setPendingMarks] = useState<
    { id: number; date: string; service: string }[]
  >([]);

  useEffect(() => {
    let cancelled = false;

    (async () => {
      try {
        const { data: sessionData } = await supabase.auth.getSession();
        const token = sessionData.session?.access_token;
        if (!token) return;

        const res = await fetch("/api/teens-attendance?pending=1", {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (!res.ok) return;

        const json = await res.json();
        if (!cancelled && Array.isArray(json.pending)) {
          setPendingMarks(json.pending);
        }
      } catch {
        /* сигнал необязателен, главная работает и без него */
      }
    })();

    return () => {
      cancelled = true;
    };
  }, []);
  const replacementRequests = useReplacementRequests();

  const t = translations[language];

  const [scheduleEntries, setScheduleEntries] = useState<
    ScheduleEntry[]
  >([]);

  const [teamMembers, setTeamMembers] = useState<TeamMember[]>(
    [],
  );

  const [scheduleMembers, setScheduleMembers] = useState<
    ScheduleMember[]
  >([]);

  const [workProjects, setWorkProjects] = useState<
    WorkProject[]
  >([]);

  const [workItems, setWorkItems] = useState<WorkItem[]>([]);

  const [teens, setTeens] = useState<Teen[]>([]);
  const [birthdayCelebrations, setBirthdayCelebrations] = useState<
    BirthdayCelebration[]
  >([]);

  const [nextTrip, setNextTrip] = useState<NextTrip | null>(null);
  const [loading, setLoading] = useState(true);
  const [moreOpen, setMoreOpen] = useState(false);
  const [moreDrag, setMoreDrag] = useState(0);
  const moreStartY = useRef<number | null>(null);
  const [menuOrder, setMenuOrder] = useState<string[]>([]);
  const [editMenu, setEditMenu] = useState(false);
  const [menuUserId, setMenuUserId] = useState<string | null>(null);

  const isRu = language === "ru";
  const verse = useMemo(() => getVerseOfTheDay(), []);

  /* личный порядок пунктов меню «Ещё»: сначала из памяти телефона, потом из базы */
  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem("tlight-menu-order") ?? "[]");
      if (Array.isArray(saved)) setMenuOrder(saved.filter((x) => typeof x === "string"));
    } catch {
      /* без хранилища работает порядок по умолчанию */
    }
    let alive = true;
    (async () => {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!alive || !user) return;
      setMenuUserId(user.id);
      const { data } = await supabase
        .from("user_menu_prefs")
        .select("menu_order")
        .eq("user_id", user.id)
        .maybeSingle();
      const order = (data as { menu_order?: string[] } | null)?.menu_order;
      if (alive && Array.isArray(order) && order.length > 0) {
        setMenuOrder(order);
        try {
          localStorage.setItem("tlight-menu-order", JSON.stringify(order));
        } catch {
          /* не страшно */
        }
      }
    })();
    return () => {
      alive = false;
    };
  }, []);

  function saveMenuOrder(next: string[]) {
    setMenuOrder(next);
    try {
      localStorage.setItem("tlight-menu-order", JSON.stringify(next));
    } catch {
      /* не страшно */
    }
    if (menuUserId) {
      void supabase
        .from("user_menu_prefs")
        .upsert({ user_id: menuUserId, menu_order: next, updated_at: new Date().toISOString() });
    }
  }

  useEffect(() => {
    loadDashboard();
    loadNextTrip();
  }, []);

  // Ближайшая поездка (необязательный блок: если таблицы нет — просто не показываем)
  async function loadNextTrip() {
    const now = new Date();
    const todayKey = `${now.getFullYear()}-${String(
      now.getMonth() + 1,
    ).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;

    const { data, error } = await supabase
      .from("trips")
      .select("id, title, start_date, end_date, location")
      .in("status", ["planned", "idea"])
      .gte("start_date", todayKey)
      .order("start_date", { ascending: true })
      .limit(1);

    if (error) {
      return;
    }

    setNextTrip((data?.[0] as NextTrip | undefined) ?? null);
  }

  async function loadDashboard() {
    setLoading(true);

    const [
      { data: scheduleData, error: scheduleError },
      { data: teamData, error: teamError },
      { data: projectsData, error: projectsError },
      { data: workItemsData, error: workItemsError },
      { data: teensData, error: teensError },
      { data: birthdayData, error: birthdayError },
    ] = await Promise.all([
      supabase
        .from("schedule_entries")
        .select(
          "id, schedule_date, service_time, entry_type, title_de, title_ru, bible_text, series, notes, material_id",
        )
        .order("schedule_date", { ascending: true })
        .order("service_time", { ascending: true }),

      supabase
        .from("team_members")
        .select(
          "id, first_name, last_name, position, status, avatar_url",
        )
        .eq("status", "active")
        .order("last_name", { ascending: true }),

      supabase
        .from("work_projects")
        .select(
          "id, title, description, status, start_date, end_date",
        )
        .in("status", ["planned", "active"])
        .order("start_date", { ascending: true })
        .order("created_at", { ascending: false }),

      supabase
        .from("work_items")
        .select(
          "id, project_id, title, status, priority, deadline",
        )
        .order("deadline", {
          ascending: true,
          nullsFirst: false,
        }),

      supabase
        .from("teens")
        .select(
          "id, first_name, last_name, birth_date, is_active",
        )
        .eq("is_active", true)
        .order("last_name", { ascending: true }),

      supabase
        .from("teen_birthday_celebrations")
        .select(
          "id, teen_id, birthday_year, celebration_date, celebrated",
        )
        .eq("birthday_year", new Date().getFullYear()),
    ]);

    if (scheduleError) {
      console.error(
        "Dashboard schedule:",
        scheduleError,
      );
    }

    if (teamError) {
      console.error("Dashboard team:", teamError);
    }

    if (projectsError) {
      console.error(
        "Dashboard work projects:",
        projectsError,
      );
    }

    if (workItemsError) {
      console.error(
        "Dashboard work items:",
        workItemsError,
      );
    }

    if (teensError) {
      console.error("Dashboard teens:", teensError);
    }

    if (birthdayError) {
      console.error(
        "Dashboard birthday celebrations:",
        birthdayError,
      );
    }

    // старые записи с 13:00 показываем как 12:30
    const entries = (scheduleData ?? []).map((entry) => ({
      ...entry,
      service_time: normalizeServiceTime(entry.service_time),
    })) as ScheduleEntry[];

    let scheduleMemberData: ScheduleMember[] = [];

    if (entries.length > 0) {
      const { data, error } = await supabase
        .from("schedule_entry_members")
        .select(
          "schedule_entry_id, team_member_id",
        )
        .in(
          "schedule_entry_id",
          entries.map((entry) => entry.id),
        );

      if (error) {
        console.error(
          "Dashboard schedule members:",
          error,
        );
      }

      scheduleMemberData = data ?? [];
    }

    setScheduleEntries(entries);
    setTeamMembers(teamData ?? []);
    setScheduleMembers(scheduleMemberData);
    setWorkProjects(projectsData ?? []);
    setWorkItems(workItemsData ?? []);
    setTeens(teensData ?? []);
    setBirthdayCelebrations(birthdayData ?? []);

    setLoading(false);
  }

  const today = useMemo(() => new Date(), []);
  const todayString = dateToString(today);

  const upcomingSchedule = useMemo(() => {
    return scheduleEntries.filter(
      (entry) => entry.schedule_date >= todayString,
    );
  }, [scheduleEntries, todayString]);

  const nextScheduleDate =
    upcomingSchedule[0]?.schedule_date ?? null;

  const nextServiceEntries = useMemo(() => {
    if (!nextScheduleDate) {
      return [];
    }

    return upcomingSchedule
      .filter(
        (entry) =>
          entry.schedule_date === nextScheduleDate,
      )
      .sort((a, b) =>
        a.service_time.localeCompare(b.service_time),
      );
  }, [nextScheduleDate, upcomingSchedule]);

  /* подростки, отметившиеся на ближайший урок (показываем тем, кто служит) */
  const [teenRsvps, setTeenRsvps] = useState<
    Record<number, { id: number; first_name: string; last_name: string }[]>
  >({});

  /* два ближайших служения (по дате и времени), для карточки «Сегодня» */
  const nearestServices = useMemo(
    () =>
      [...upcomingSchedule]
        .sort((a, b) =>
          `${a.schedule_date} ${a.service_time}`.localeCompare(
            `${b.schedule_date} ${b.service_time}`,
          ),
        )
        .slice(0, 2),
    [upcomingSchedule],
  );

  /* ближайшее служение, на котором служит текущий человек */
  const myNextService = useMemo(() => {
    const myId = myService.me?.memberId;

    if (myId == null) {
      return null;
    }

    const mine = new Set(
      scheduleMembers
        .filter((row) => row.team_member_id === myId)
        .map((row) => row.schedule_entry_id),
    );

    return (
      [...upcomingSchedule]
        .sort((a, b) =>
          `${a.schedule_date} ${a.service_time}`.localeCompare(
            `${b.schedule_date} ${b.service_time}`,
          ),
        )
        .find((entry) => mine.has(entry.id)) ?? null
    );
  }, [myService.me?.memberId, scheduleMembers, upcomingSchedule]);

  const nextEntryIds = nearestServices.map((entry) => entry.id).join(",");

  useEffect(() => {
    if (!nextEntryIds) {
      setTeenRsvps({});
      return;
    }

    let cancelled = false;

    supabase
      .from("lesson_rsvp")
      .select("id, schedule_entry_id, first_name, last_name")
      .in("schedule_entry_id", nextEntryIds.split(",").map(Number))
      .then(({ data, error }) => {
        if (cancelled || error) return;

        const grouped: Record<number, { id: number; first_name: string; last_name: string }[]> = {};

        for (const row of data ?? []) {
          const key = row.schedule_entry_id as number;
          (grouped[key] ??= []).push({
            id: row.id as number,
            first_name: row.first_name as string,
            last_name: row.last_name as string,
          });
        }

        for (const list of Object.values(grouped)) {
          list.sort((a, b) =>
            `${a.first_name} ${a.last_name}`.localeCompare(`${b.first_name} ${b.last_name}`, "de", {
              sensitivity: "base",
            }),
          );
        }

        setTeenRsvps(grouped);
      });

    return () => {
      cancelled = true;
    };
  }, [nextEntryIds]);

  const calendarPreview = useMemo(() => {
    const dates: string[] = [];

    for (const entry of upcomingSchedule) {
      if (!dates.includes(entry.schedule_date)) {
        dates.push(entry.schedule_date);
      }

      if (dates.length >= 4) {
        break;
      }
    }

    return dates;
  }, [upcomingSchedule]);

  const upcomingBirthdays = useMemo(() => {
    const currentYear = today.getFullYear();

    return teens
      .map((teen) => {
        const celebration = birthdayCelebrations.find(
          (item) =>
            item.teen_id === teen.id &&
            item.birthday_year === currentYear,
        );

        if (celebration?.celebrated) {
          return null;
        }

        const celebrationDate =
          getBirthdayCelebrationCandidate(
            teen.birth_date,
            today,
          );

        if (!celebrationDate) {
          return null;
        }

        return {
          teen,
          birthdayDate: getBirthdayDateForYear(
            teen.birth_date,
            currentYear,
          ),
          celebrationDate,
        };
      })
      .filter(
        (item): item is NonNullable<typeof item> =>
          item !== null,
      )
      .sort(
        (a, b) =>
          a.birthdayDate.getTime() -
          b.birthdayDate.getTime(),
      );
  }, [teens, birthdayCelebrations, today]);

  const currentWork = useMemo(() => {
    const active = workProjects.find(
      (project) => project.status === "active",
    );

    if (active) {
      return active;
    }

    return (
      workProjects.find(
        (project) => project.status === "planned",
      ) ?? null
    );
  }, [workProjects]);

  const currentWorkItems = useMemo(() => {
    if (!currentWork) {
      return [];
    }

    return workItems.filter(
      (item) => item.project_id === currentWork.id,
    );
  }, [currentWork, workItems]);

  const currentWorkStats = useMemo(() => {
    const total = currentWorkItems.length;

    const completed = currentWorkItems.filter(
      (item) => item.status === "completed",
    ).length;

    const inProgress = currentWorkItems.filter(
      (item) => item.status === "in_progress",
    ).length;

    const open = currentWorkItems.filter(
      (item) => item.status === "open",
    ).length;

    const progress =
      total > 0
        ? Math.round((completed / total) * 100)
        : 0;

    return {
      total,
      completed,
      inProgress,
      open,
      progress,
    };
  }, [currentWorkItems]);

  function getScheduleMembers(entryId: number) {
    const memberIds = scheduleMembers
      .filter(
        (item) =>
          item.schedule_entry_id === entryId,
      )
      .map((item) => item.team_member_id);

    return teamMembers.filter((member) =>
      memberIds.includes(member.id),
    );
  }

  function getScheduleTitle(entry: ScheduleEntry) {
    if (language === "de") {
      return (
        entry.title_de ||
        entry.title_ru ||
        "Ohne Titel"
      );
    }

    return (
      entry.title_ru ||
      entry.title_de ||
      "Без названия"
    );
  }

  /*
   * Нажатие на карточку служения — открываем расписание
   * сразу на этой дате (страница сама прокрутит к нужному дню).
   */
  function openService(entry: ScheduleEntry) {
    router.push(`/schedule?date=${entry.schedule_date}`);
  }

  function getProjectProgress(projectId: number) {
    const items = workItems.filter(
      (item) => item.project_id === projectId,
    );

    if (items.length === 0) {
      return 0;
    }

    const done = items.filter(
      (item) => item.status === "completed",
    ).length;

    return Math.round((done / items.length) * 100);
  }

  /*
   * Menü "Mehr".
   *
   * Идеи убраны.
   */
  const moreItems = [
    {
      href: "/work",
      label: isRu ? "Проекты" : "Projekte",
      description: isRu
        ? "Общие проекты команды"
        : "Gemeinsame Projekte",
      icon: BriefcaseBusiness,
    },
    {
      href: "/bible-challenge",
      label: "Bibel-Challenge",
      description: isRu
        ? "Задания, участники и проверка"
        : "Aufgaben, Teilnehmer und Prüfung",
      icon: BookOpen,
    },
    {
      href: "/rsvp",
      label: isRu ? "Кабинет подростков" : "Teens-Cabinet",
      description: isRu
        ? "Кто пришёл, статистика и что видят подростки"
        : "Anwesenheit, Statistik und Teens-Ansicht",
      icon: ClipboardList,
    },
    {
      href: "/games",
      label: isRu ? "Игры" : "Spiele",
      description: isRu
        ? "Квиз и мафия для урока, доступ для подростков"
        : "Quiz und Mafia für den Unterricht, Zugriff für Teens",
      icon: Gamepad2,
    },
    {
      href: "/birthdays",
      label: isRu ? "Дни рождения" : "Geburtstage",
      description: isRu
        ? "Кто за кого отвечает"
        : "Wer für wen zuständig ist",
      icon: Cake,
    },
    {
      href: "/team",
      label: isRu ? "Команда" : "Team",
      description: isRu
        ? "Участники команды"
        : "Teammitglieder",
      icon: Users,
    },
    {
      href: "/teens",
      label: isRu ? "Подростки" : "Teens",
      description: isRu
        ? "Список подростков"
        : "Teenager",
      icon: UserRound,
    },
    {
      href: "/teenie-plus",
      label: "Teenie+",
      description: isRu
        ? "Посещаемость и список покупок"
        : "Anwesenheit und Einkaufsliste",
      icon: ListChecks,
    },
    {
      href: "/forms",
      label: isRu ? "Формы" : "Formulare",
      description: isRu
        ? "Запись на мероприятия и опросы"
        : "Anmeldungen und Umfragen",
      icon: ClipboardList,
    },
    {
      href: "/trips",
      label: isRu ? "Поездки" : "Fahrten & Freizeiten",
      description: isRu
        ? "Голосования и планирование поездок"
        : "Abstimmungen und Planung",
      icon: Bus,
    },
    {
      href: "/camps",
      label: "T-Camp",
      description: isRu
        ? "Подготовка подросткового лагеря"
        : "Vorbereitung des Teen-Camps",
      icon: Tent,
    },
    {
      href: reminder.exempt ? "/availability?tab=overview" : "/availability",
      label: reminder.exempt
        ? isRu
          ? "Сводка: кто когда может"
          : "Übersicht: wer wann kann"
        : isRu
          ? "Когда могу служить"
          : "Wann ich dienen kann",
      description: reminder.exempt
        ? isRu
          ? "Доступность команды по воскресеньям"
          : "Verfügbarkeit des Teams an Sonntagen"
        : isRu
          ? "Мои воскресенья и служения"
          : "Meine Sonntage und Gottesdienste",
      icon: reminder.exempt ? Users : CalendarCheck,
    },
    {
      href: "/settings",
      label: isRu ? "Настройки" : "Einstellungen",
      description: isRu
        ? "Аккаунт и система"
        : "Konto und System",
      icon: SettingsIcon,
    },
  ];

  const keyOf = (href: string) => href.split("?")[0];
  const rank = (href: string) => {
    const i = menuOrder.indexOf(keyOf(href));
    return i === -1 ? 1000 : i;
  };
  const orderedItems = moreItems
    .map((item, index) => ({ item, index }))
    .sort((a, b) => rank(a.item.href) - rank(b.item.href) || a.index - b.index)
    .map((x) => x.item);

  function moveItem(href: string, dir: -1 | 1) {
    const keys = orderedItems.map((i) => keyOf(i.href));
    const at = keys.indexOf(keyOf(href));
    const to = at + dir;
    if (at < 0 || to < 0 || to >= keys.length) return;
    [keys[at], keys[to]] = [keys[to], keys[at]];
    saveMenuOrder(keys);
  }

  return (
    <>
      <main className="min-h-screen overflow-x-hidden bg-[#f7f7f6] text-neutral-900">
        {/* =====================================================
            MOBILE HEADER
        ====================================================== */}
        <header className="sticky top-0 z-30 border-b border-[#e6e7e8] bg-[#f7f7f6]/95 px-4 py-3 backdrop-blur-xl">
          <div className="mx-auto flex w-full max-w-[760px] items-center justify-between">
            <div className="flex min-w-0 items-center gap-3">
              <Image
                src="/tlite-logo.png"
                alt="TLight"
                width={46}
                height={46}
                priority
                className="h-[46px] w-[46px] shrink-0 rounded-[13px]"
              />

              <div className="min-w-0">
                <div className="text-[20px] font-bold leading-none tracking-[-0.04em] text-[#111820]">
                  TLight
                </div>

                <div className="mt-1 text-[8px] font-semibold uppercase leading-[1.1] tracking-[0.14em] text-[#8a939d]">
                  {t.common.teamWorkspace}
                </div>
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-2">
            {/* IDEAS */}
            <button
              type="button"
              onClick={() => router.push("/ideas")}
              aria-label={isRu ? "Идеи" : "Ideen"}
              className={`relative flex h-12 w-12 shrink-0 items-center justify-center rounded-full border transition active:scale-95 ${
                ideas.unread
                  ? "border-[#ffc93c] bg-[#ffc93c] text-[#1b2431] shadow-[0_0_0_4px_rgba(255,201,60,0.35)]"
                  : "border-[#ffe08a] bg-[#fff4d1] text-[#9a6b00] shadow-[0_2px_8px_rgba(17,24,32,0.05)]"
              }`}
            >
              <Lightbulb
                size={21}
                strokeWidth={2}
                fill={ideas.unread ? "currentColor" : "none"}
              />
            </button>

            {/* MORE */}
            <button
              type="button"
              onClick={() =>
                setMoreOpen((value) => !value)
              }
              aria-label={
                isRu ? "Ещё" : "Mehr"
              }
              className={`relative flex h-12 w-12 shrink-0 items-center justify-center rounded-full border shadow-[0_2px_8px_rgba(17,24,32,0.05)] transition active:scale-95 ${
                moreOpen
                  ? "border-[#111820] bg-[#111820] text-white"
                  : "border-[#dfe2e5] bg-white text-[#374353]"
              }`}
            >
              {moreOpen ? (
                <X
                  size={21}
                  strokeWidth={2.1}
                />
              ) : (
                <MoreIcon size={22} />
              )}

              {(reminder.needed || tripsReminder.needed || workNew.unread || pendingMarks.length > 0) && !moreOpen && (
                <ReminderDot className="right-0 top-0" />
              )}
            </button>
            </div>
          </div>
        </header>

        <div className="mx-auto w-full max-w-[760px] px-4 pb-28 sm:px-6">
          <InstallBanner isRu={isRu} />
          <WhatsNew isRu={isRu} />

          {pendingMarks.length > 0 && (
            <button
              type="button"
              onClick={() => router.push(`/rsvp?entry=${pendingMarks[0].id}`)}
              className="mb-4 flex w-full items-center justify-between gap-3 rounded-2xl bg-red-500 px-4 py-3.5 text-left text-white"
            >
              <span>
                <span className="block text-[14px] font-bold">
                  {isRu
                    ? "Отметьте, кто был на уроке"
                    : "Markiere, wer im Unterricht war"}
                </span>
                <span className="block text-[12px] text-white/80">
                  {new Date(`${pendingMarks[0].date}T12:00:00`).toLocaleDateString(
                    isRu ? "ru-RU" : "de-DE",
                    { weekday: "long", day: "numeric", month: "long" },
                  )}
                  {" · "}
                  {pendingMarks[0].service}
                </span>
              </span>
              <span className="text-[13px] font-bold">
                {isRu ? "Открыть" : "Öffnen"}
              </span>
            </button>
          )}

          {!loading && (
            <TodayCard
              isRu={isRu}
              firstName={myService.me?.name.split(" ")[0] ?? null}
              nextDate={(myNextService ?? (reminder.exempt ? null : nearestServices[0]))?.schedule_date ?? null}
              nextTime={(myNextService ?? (reminder.exempt ? null : nearestServices[0]))?.service_time ?? null}
              iServe={!!myNextService}
            >
            <div className="mb-2.5 mt-4 flex items-end justify-between gap-4 px-1">
              <h2 className="text-[13px] font-bold uppercase tracking-[0.1em] text-neutral-500">
                {isRu ? "Ближайшие служения" : "Nächste Dienste"}
              </h2>

              <button
                type="button"
                onClick={() => router.push("/schedule")}
                className="shrink-0 text-[13px] font-semibold text-neutral-500"
              >
                {t.dashboard.viewAll}
              </button>
            </div>

            {loading ? (
              <div className="h-[130px] animate-pulse rounded-[22px] bg-white" />
            ) : nearestServices.length === 0 ? (
              <div className="rounded-[22px] border border-neutral-200 bg-white px-6 py-8 text-center shadow-[0_4px_18px_rgba(17,24,32,0.04)]">
                <CalendarDays
                  size={26}
                  className="mx-auto text-neutral-300"
                />

                <p className="mt-3 text-[14px] font-medium text-neutral-400">
                  {isRu
                    ? "Ближайших служений пока нет"
                    : "Keine kommenden Dienste"}
                </p>
              </div>
            ) : (
              <div className="space-y-2.5">
                {nearestServices.map(
                  (entry) => {
                    const members =
                      getScheduleMembers(
                        entry.id,
                      );

                    return (
                      <div key={entry.id}>
                      <button
                        type="button"
                        onClick={() =>
                          openService(entry)
                        }
                        className="group w-full overflow-hidden rounded-[22px] border border-neutral-200 bg-white text-left shadow-[0_4px_18px_rgba(17,24,32,0.05)] transition active:scale-[0.995]"
                      >
                        <div className="flex">
                          <div className="relative flex w-[78px] shrink-0 flex-col items-center justify-center overflow-hidden bg-[#1b2431] px-2 py-3 text-white">
                            <span
                              aria-hidden="true"
                              className="absolute bottom-0 right-0 h-9 w-9 bg-[#ffc93c] [clip-path:polygon(100%_0,100%_100%,0_100%)]"
                            />
                            <Clock3
                              size={17}
                              strokeWidth={1.7}
                              className="relative mb-2 text-[#ffc93c]"
                            />

                            <span className="relative text-[19px] font-bold leading-none tracking-[-0.04em]">
                              {entry.service_time}
                            </span>
                          </div>

                          <div className="min-w-0 flex-1 p-3.5">
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0">
                                <p className="text-[11px] font-medium capitalize text-neutral-400">
                                  {formatDate(
                                    entry.schedule_date,
                                    language,
                                    {
                                      weekday:
                                        "long",
                                      day: "2-digit",
                                      month: "long",
                                    },
                                  )}
                                </p>

                                <h2 className="mt-0.5 line-clamp-2 text-[17px] font-bold leading-[1.15] tracking-[-0.03em] text-neutral-950">
                                  {getScheduleTitle(
                                    entry,
                                  )}
                                </h2>
                              </div>

                              <ArrowRight
                                size={18}
                                className="mt-1 shrink-0 text-neutral-300"
                              />
                            </div>

                            {(entry.bible_text ||
                              entry.material_id != null) && (
                              <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[12px] font-medium text-neutral-500">
                                {entry.bible_text && (
                                  <span className="truncate">
                                    {entry.bible_text}
                                  </span>
                                )}

                                {entry.material_id != null && (
                                  <span className="inline-flex items-center gap-1 text-[#111820]">
                                    <FileText size={12} />
                                    {isRu
                                      ? "Материал"
                                      : "Material"}
                                  </span>
                                )}
                              </div>
                            )}

                            <div className="mt-2.5 flex flex-wrap gap-1.5">
                              {members.length > 0 ? (
                                members.map(
                                  (member) => (
                                    <span
                                      key={
                                        member.id
                                      }
                                      className="inline-flex items-center gap-2 rounded-full bg-[#f1f2f3] py-1 pl-1 pr-3 leading-none"
                                    >
                                      <Avatar
                                        src={member.avatar_url}
                                        initials={`${member.first_name.charAt(0)}${member.last_name.charAt(0)}`.toUpperCase()}
                                        className="h-7 w-7 rounded-full bg-[#111820] text-[9px] font-bold text-white"
                                      />

                                      <span>
                                        <span className="text-[15px] font-bold text-[#111820]">
                                          {
                                            member.first_name
                                          }
                                        </span>{" "}
                                        <span className="text-[12px] font-medium text-neutral-500">
                                          {
                                            member.last_name
                                          }
                                        </span>
                                      </span>
                                    </span>
                                  ),
                                )
                              ) : (
                                <span className="text-[12px] text-neutral-400">
                                  {isRu
                                    ? "Служители не назначены"
                                    : "Keine Mitarbeiter zugewiesen"}
                                </span>
                              )}
                            </div>
                          </div>
                        </div>
                      </button>

                      {myService.me &&
                        members.some(
                          (member) =>
                            member.id === myService.me?.memberId,
                        ) && (
                          <CancelServiceButton
                            entry={entry}
                            me={myService.me}
                            requested={myService.requested.has(
                              String(entry.id),
                            )}
                            isRu={isRu}
                            onChanged={myService.reload}
                          />
                        )}

                      {myService.me &&
                        members.some(
                          (member) =>
                            member.id === myService.me?.memberId,
                        ) && (
                          <button
                            type="button"
                            onClick={() => router.push("/rsvp")}
                            className="mt-2 w-full rounded-[18px] border border-[#e9e3d3] bg-[#fff4d1] px-3.5 py-3 text-left active:scale-[0.995]"
                          >
                            <span className="flex items-center justify-between gap-2">
                              <span className="text-[12px] font-bold text-[#9a6b00]">
                                {isRu ? "Подростки отметились" : "Teens haben sich eingetragen"}
                              </span>
                              <span className="rounded-full bg-[#1b2431] px-2.5 py-0.5 text-[12px] font-extrabold text-[#ffc93c]">
                                {(teenRsvps[entry.id] ?? []).length}
                              </span>
                            </span>

                            {(teenRsvps[entry.id] ?? []).length > 0 && (
                              <span className="mt-1.5 block text-[13px] font-semibold leading-5 text-[#1b2431]">
                                {(teenRsvps[entry.id] ?? [])
                                  .map((teen) => `${teen.first_name} ${teen.last_name.charAt(0)}.`)
                                  .join(", ")}
                              </span>
                            )}
                          </button>
                        )}
                      </div>
                    );
                  },
                )}
              </div>
            )}
            </TodayCard>
          )}

          {loading && (
            <div className="mt-4 h-[200px] animate-pulse rounded-[26px] bg-white" />
          )}

          {/* =====================================================
              NEW IDEA
          ====================================================== */}
          {workNew.unread && (
            <button
              type="button"
              onClick={() =>
                router.push(
                  workNew.latest && workNew.count === 1
                    ? `/work/${workNew.latest.id}`
                    : "/work",
                )
              }
              className="mt-4 flex w-full items-center gap-3 rounded-[18px] bg-[#1b2431] px-3.5 py-2.5 text-left transition active:scale-[0.99]"
            >
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[12px] bg-[#ffc93c] text-[#1b2431]">
                <BriefcaseBusiness size={18} />
              </span>

              <span className="min-w-0 flex-1">
                <span className="block text-[13px] font-bold text-[#ffc93c]">
                  {isRu ? "Новый проект" : "Neues Projekt"}
                  {workNew.count > 1 ? ` · ${workNew.count}` : ""}
                </span>

                {workNew.latest && (
                  <span className="block truncate text-[12px] text-white/70">
                    {workNew.latest.title}
                  </span>
                )}
              </span>

              <ChevronRight size={18} className="shrink-0 text-[#ffc93c]" />
            </button>
          )}

          {ideas.unread && (
            <button
              type="button"
              onClick={() => router.push("/ideas")}
              className="mt-4 flex w-full items-center gap-3 rounded-[18px] border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-left transition active:scale-[0.99]"
            >
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[12px] bg-amber-300 text-[#111820]">
                <Lightbulb size={18} fill="currentColor" />
              </span>

              <span className="min-w-0 flex-1">
                <span className="block text-[13px] font-bold text-amber-900">
                  {isRu ? "Новая идея" : "Neue Idee"}
                  {ideas.count > 1 ? ` · ${ideas.count}` : ""}
                </span>

                {ideas.latestAuthor && (
                  <span className="block truncate text-[12px] text-amber-800/80">
                    {isRu ? "от" : "von"} {ideas.latestAuthor}
                  </span>
                )}
              </span>

              <ArrowRight size={16} className="shrink-0 text-amber-500" />
            </button>
          )}

          {/* =====================================================
              REPLACEMENT REQUESTS (admins)
          ====================================================== */}
          {replacementRequests.length > 0 && (
            <button
              type="button"
              onClick={() =>
                router.push(`/schedule?date=${replacementRequests[0].date}`)
              }
              className="mt-5 flex w-full items-center gap-3 rounded-[20px] border border-red-200 bg-red-50 px-4 py-3.5 text-left transition active:scale-[0.99]"
            >
              <span className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-[13px] bg-red-500 text-white">
                <Users size={19} />
                <ReminderDot className="-right-0.5 -top-0.5" />
              </span>

              <span className="min-w-0 flex-1">
                <span className="block text-[13px] font-bold text-red-800">
                  {isRu ? "Нужна замена" : "Ersatz gesucht"}
                  {replacementRequests.length > 1
                    ? ` · ${replacementRequests.length}`
                    : ""}
                </span>

                <span className="mt-0.5 block truncate text-[12px] text-red-700/80">
                  {replacementRequests
                    .slice(0, 2)
                    .map((item) => {
                      const [, month, day] = item.date.split("-");
                      return `${item.name} · ${day}.${month} ${item.time}`;
                    })
                    .join(", ")}
                  {replacementRequests.length > 2
                    ? ` +${replacementRequests.length - 2}`
                    : ""}
                </span>
              </span>
            </button>
          )}

          {/* =====================================================
              MY TEENS BIRTHDAYS
          ====================================================== */}
          {myTeenBirthdays.length > 0 && (
            <button
              type="button"
              onClick={() => router.push("/birthdays")}
              className="mt-5 flex w-full items-center gap-3 rounded-[20px] border border-amber-200 bg-amber-50 px-4 py-3.5 text-left transition active:scale-[0.99]"
            >
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[13px] bg-amber-300 text-[#111820]">
                <Cake size={19} />
              </span>

              <span className="min-w-0 flex-1">
                <span className="block text-[13px] font-bold text-amber-900">
                  {isRu ? "Поздравь своих подростков" : "Gratuliere deinen Teenagern"}
                </span>

                <span className="mt-0.5 block truncate text-[12px] text-amber-800/80">
                  {myTeenBirthdays
                    .slice(0, 3)
                    .map((item) => `${item.name} · ${shortDays(item.days, isRu)}`)
                    .join(", ")}
                  {myTeenBirthdays.length > 3 ? ` +${myTeenBirthdays.length - 3}` : ""}
                </span>
              </span>
            </button>
          )}

          {/* =====================================================
              AVAILABILITY REMINDER
          ====================================================== */}
          {reminder.needed && (
            <button
              type="button"
              onClick={() => router.push("/availability")}
              className="mt-5 flex w-full items-center gap-3 rounded-[20px] border border-red-200 bg-red-50 px-4 py-3.5 text-left transition active:scale-[0.99]"
            >
              <span className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-[13px] bg-red-500 text-white">
                <CalendarCheck size={19} />
                <ReminderDot className="-right-0.5 -top-0.5" />
              </span>

              <span className="min-w-0 flex-1">
                <span className="block text-[14px] font-bold text-red-700">
                  {isRu
                    ? "Запиши, когда сможешь служить"
                    : "Trage ein, wann du dienen kannst"}
                </span>

                <span className="block text-[12px] text-red-600/80">
                  {isRu
                    ? `Нужно заполнить на ${reminder.nextMonth.toLocaleDateString("ru-RU", { month: "long" })}`
                    : `Bitte für ${reminder.nextMonth.toLocaleDateString("de-DE", { month: "long" })} ausfüllen`}
                </span>
              </span>

              <ArrowRight size={18} className="shrink-0 text-red-400" />
            </button>
          )}

          {/* =====================================================
              MY PROJECT TASKS
          ====================================================== */}
          {myTasks.length > 0 && (
            <section className="mt-6">
              <h2 className="mb-3 text-[19px] font-bold tracking-[-0.04em] text-neutral-950">
                {isRu ? "Мои задачи" : "Meine Aufgaben"}
              </h2>

              <div className="divide-y divide-[#ece6d6] overflow-hidden rounded-[20px] border border-[#e9e3d3] bg-white">
                {myTasks.slice(0, 6).map((task) => (
                  <button
                    type="button"
                    key={task.id}
                    onClick={() => router.push(`/work/${task.project_id}`)}
                    className="flex w-full items-center gap-3 px-3.5 py-3 text-left transition active:bg-[#fffdf8]"
                  >
                    <span
                      className={`h-2.5 w-2.5 shrink-0 rounded-full ${
                        task.status === "in_progress"
                          ? "bg-[#ffc93c]"
                          : "bg-[#c4bda9]"
                      }`}
                    />

                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[14px] font-semibold text-[#1b2431]">
                        {task.title}
                      </span>

                      <span className="block truncate text-[12px] text-[#8f897a]">
                        {task.project_title}
                        {task.deadline
                          ? ` · ${new Date(`${task.deadline}T12:00:00`).toLocaleDateString(
                              isRu ? "ru-RU" : "de-DE",
                              { day: "2-digit", month: "short" },
                            )}`
                          : ""}
                      </span>
                    </span>

                    <span
                      className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-bold ${
                        task.status === "in_progress"
                          ? "bg-[#fff4d1] text-[#9a6b00]"
                          : "bg-[#f3efe3] text-[#6f6a5c]"
                      }`}
                    >
                      {task.status === "in_progress"
                        ? isRu
                          ? "В работе"
                          : "In Arbeit"
                        : isRu
                          ? "Открыто"
                          : "Offen"}
                    </span>
                  </button>
                ))}
              </div>
            </section>
          )}

          {/* =====================================================
              VERSE OF THE DAY
          ====================================================== */}
          <section className="mt-3">
            <div className="rounded-[20px] border border-neutral-200 bg-white px-4 py-3.5 shadow-[0_2px_10px_rgba(17,24,32,0.03)]">
              <div className="flex items-center gap-2">
                <span className="flex h-7 w-7 items-center justify-center rounded-[9px] bg-[#111820] text-white">
                  <BookOpen size={14} />
                </span>

                <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-neutral-400">
                  {isRu
                    ? "Слово на сегодня"
                    : "Wort für heute"}
                </p>
              </div>

              <p className="mt-2.5 text-[15px] font-medium leading-[1.5] text-[#1a232d]">
                «{isRu ? verse.ru : verse.de}»
              </p>

              <p className="mt-2 text-[12px] font-bold text-neutral-500">
                {isRu ? verse.ref.ru : verse.ref.de}
                <span className="font-medium text-neutral-300">
                  {" · "}
                  {isRu
                    ? "Синодальный перевод"
                    : "Lutherbibel 1912"}
                </span>
              </p>
            </div>
          </section>

          {/* =====================================================
              TEEN BIRTHDAYS
          ====================================================== */}
          {!loading && upcomingBirthdays.length > 0 && (
            <section className="mt-4">
              <div className="overflow-hidden rounded-[20px] border border-neutral-200 bg-white shadow-[0_4px_18px_rgba(17,24,32,0.04)]">
                <div className="flex items-center justify-between gap-3 border-b border-neutral-100 px-3.5 py-2.5">
                  <div className="flex min-w-0 items-center gap-3">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[13px] bg-[#111820] text-white">
                      <Cake size={18} strokeWidth={1.8} />
                    </div>

                    <div className="min-w-0">
                      <p className="text-[14px] font-bold text-neutral-900">
                        {isRu
                          ? "Дни рождения"
                          : "Geburtstage"}
                      </p>

                      <p className="mt-0.5 text-[11px] text-neutral-400">
                        {isRu
                          ? "Кого не забыть поздравить"
                          : "Wen ihr nicht vergessen solltet"}
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() =>
                      router.push("/teens")
                    }
                    className="shrink-0 text-[12px] font-semibold text-neutral-500"
                  >
                    {isRu
                      ? "Подростки"
                      : "Teens"}
                  </button>
                </div>

                <div className="divide-y divide-neutral-100">
                  {upcomingBirthdays.map(
                    ({
                      teen,
                      birthdayDate,
                      celebrationDate,
                    }) => (
                      <div
                        key={teen.id}
                        className="flex items-center gap-3 px-3.5 py-2.5"
                      >
                        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-neutral-100 text-neutral-700">
                          <span className="text-[13px] font-bold">
                            {teen.first_name.charAt(0)}
                            {teen.last_name.charAt(0)}
                          </span>
                        </div>

                        <div className="min-w-0 flex-1">
                          <p className="truncate text-[13px] font-semibold text-neutral-900">
                            {teen.first_name}{" "}
                            {teen.last_name}
                          </p>

                          <p className="mt-0.5 text-[11px] text-neutral-400">
                            {formatDate(
                              dateToString(
                                birthdayDate,
                              ),
                              language,
                              {
                                day: "2-digit",
                                month: "long",
                              },
                            )}
                          </p>

                          <p className="mt-1 text-[10px] font-medium text-neutral-500">
                            {isRu
                              ? `Поздравить ${formatDate(
                                  celebrationDate,
                                  language,
                                  {
                                    weekday:
                                      "long",
                                    day: "2-digit",
                                    month: "long",
                                  },
                                )}`
                              : `Am ${formatDate(
                                  celebrationDate,
                                  language,
                                  {
                                    weekday:
                                      "long",
                                    day: "2-digit",
                                    month: "long",
                                  },
                                )} gratulieren`}
                          </p>
                        </div>
                      </div>
                    ),
                  )}
                </div>
              </div>
            </section>
          )}

          {/* =====================================================
              SERVICE DATE SUMMARY
          ====================================================== */}
          {nextScheduleDate && (
            <section className="mt-4">
              <button
                type="button"
                onClick={() =>
                  router.push("/schedule")
                }
                className="flex w-full items-center justify-between rounded-[20px] border border-neutral-200 bg-white px-3.5 py-2.5 text-left shadow-[0_2px_10px_rgba(17,24,32,0.03)]"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[13px] bg-neutral-100 text-neutral-600">
                    <CalendarRange size={19} />
                  </div>

                  <div className="min-w-0">
                    <p className="text-[13px] font-semibold text-neutral-800">
                      {formatDate(
                        nextScheduleDate,
                        language,
                        {
                          weekday: "long",
                          day: "2-digit",
                          month: "long",
                        },
                      )}
                    </p>

                    <p className="mt-0.5 text-[11px] text-neutral-400">
                      {nextServiceEntries.length ===
                      1
                        ? isRu
                          ? "1 служение"
                          : "1 Dienst"
                        : isRu
                          ? `${nextServiceEntries.length} служения`
                          : `${nextServiceEntries.length} Dienste`}
                    </p>
                  </div>
                </div>

                <ArrowRight
                  size={18}
                  className="shrink-0 text-neutral-300"
                />
              </button>
            </section>
          )}

          {/* =====================================================
              NEXT TRIP
          ====================================================== */}
          {nextTrip && (
            <section className="mt-3">
              <button
                type="button"
                onClick={() => router.push(`/trips?trip=${nextTrip.id}`)}
                className="flex w-full items-center gap-3 rounded-[20px] border border-neutral-200 bg-white px-3.5 py-2.5 text-left shadow-[0_2px_10px_rgba(17,24,32,0.03)] transition active:scale-[0.99]"
              >
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[12px] bg-[#111820] text-white">
                  <Bus size={17} />
                </span>

                <span className="min-w-0 flex-1">
                  <span className="block text-[10px] font-semibold uppercase tracking-[0.1em] text-neutral-400">
                    {isRu
                      ? "Ближайшая поездка"
                      : "Nächste Fahrt"}
                  </span>

                  <span className="block truncate text-[14px] font-bold text-[#111820]">
                    {nextTrip.title}
                  </span>

                  <span className="mt-0.5 flex items-center gap-2 text-[11px] text-neutral-500">
                    <span>
                      {formatProjectPeriod(
                        nextTrip.start_date,
                        nextTrip.end_date,
                        language,
                      )}
                    </span>

                    {nextTrip.location && (
                      <span className="inline-flex min-w-0 items-center gap-0.5 truncate">
                        <MapPin size={11} />
                        {nextTrip.location}
                      </span>
                    )}
                  </span>
                </span>

                <ArrowRight
                  size={16}
                  className="shrink-0 text-neutral-300"
                />
              </button>
            </section>
          )}

          {/* =====================================================
              CURRENT WORK
          ====================================================== */}
          <section className="mt-6">
            <div className="mb-3 flex items-end justify-between gap-4">
              <h2 className="text-[19px] font-bold tracking-[-0.04em] text-neutral-950">
                {isRu
                  ? "Текущие проекты"
                  : "Aktuelle Projekte"}
              </h2>

              <button
                type="button"
                onClick={() => router.push("/work")}
                className="shrink-0 text-[13px] font-semibold text-neutral-500"
              >
                {t.dashboard.viewAll}
              </button>
            </div>

            {loading ? (
              <div className="h-[90px] animate-pulse rounded-[20px] bg-white" />
            ) : workProjects.length === 0 ? (
              <button
                type="button"
                onClick={() => router.push("/work")}
                className="w-full rounded-[20px] border border-neutral-200 bg-white px-4 py-4 text-left text-[13px] font-medium text-neutral-400 shadow-[0_2px_10px_rgba(17,24,32,0.03)]"
              >
                {isRu
                  ? "Пока нет текущих проектов"
                  : "Noch keine aktuellen Projekte"}
              </button>
            ) : (
              <div className="divide-y divide-neutral-100 overflow-hidden rounded-[20px] border border-neutral-200 bg-white shadow-[0_2px_10px_rgba(17,24,32,0.03)]">
                {workProjects
                  .slice(0, 5)
                  .map((project) => {
                    const progress =
                      getProjectProgress(project.id);

                    return (
                      <button
                        type="button"
                        key={project.id}
                        onClick={() =>
                          router.push(
                            `/work/${project.id}`,
                          )
                        }
                        className="block w-full px-3.5 py-3 text-left transition active:bg-neutral-50"
                      >
                        <div className="flex items-center justify-between gap-3">
                          <span className="min-w-0 flex-1 truncate text-[14px] font-semibold text-[#111820]">
                            {project.title}
                          </span>

                          <span className="shrink-0 text-[13px] font-bold tabular-nums text-neutral-700">
                            {progress}%
                          </span>
                        </div>

                        <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-neutral-100">
                          <div
                            className="h-full rounded-full bg-gradient-to-r from-[#1b2431] to-[#ffc93c] transition-all"
                            style={{
                              width: `${progress}%`,
                            }}
                          />
                        </div>
                      </button>
                    );
                  })}
              </div>
            )}
          </section>

          {/* =====================================================
              CALENDAR PREVIEW
          ====================================================== */}
          <section className="mt-6">
            <div className="mb-3 flex items-end justify-between gap-4">
              <div>
                <h2 className="text-[19px] font-bold tracking-[-0.045em] text-neutral-950">
                  {t.navigation.calendar}
                </h2>

                <p className="mt-0.5 text-[12px] text-neutral-500">
                  {isRu
                    ? "Ближайшие даты"
                    : "Die nächsten Termine"}
                </p>
              </div>

              <button
                type="button"
                onClick={() =>
                  router.push("/calendar")
                }
                className="text-[13px] font-semibold text-neutral-500"
              >
                {t.dashboard.viewAll}
              </button>
            </div>

            <div className="overflow-hidden rounded-[22px] border border-neutral-200 bg-white shadow-[0_4px_18px_rgba(17,24,32,0.04)]">
              <div className="flex items-center justify-between border-b border-neutral-100 px-4 py-3">
                <div className="flex items-center gap-3">
                  <div className="flex h-9 w-9 items-center justify-center rounded-[14px] bg-neutral-100 text-neutral-700">
                    <CalendarDays
                      size={21}
                      strokeWidth={1.8}
                    />
                  </div>

                  <div>
                    <p className="text-[14px] font-semibold text-neutral-900">
                      {nextScheduleDate
                        ? formatDate(
                            nextScheduleDate,
                            language,
                            {
                              month: "long",
                              year: "numeric",
                            },
                          )
                        : isRu
                          ? "Календарь"
                          : "Kalender"}
                    </p>

                    <p className="mt-0.5 text-[11px] text-neutral-400">
                      {isRu
                        ? "Ближайшие события"
                        : "Nächste Termine"}
                    </p>
                  </div>
                </div>

                <ArrowRight
                  size={18}
                  className="text-neutral-300"
                />
              </div>

              {calendarPreview.length === 0 ? (
                <div className="px-5 py-6 text-center text-sm text-neutral-400">
                  {isRu
                    ? "Пока нет запланированных дат"
                    : "Noch keine Termine geplant"}
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-2.5 p-3 sm:grid-cols-4">
                  {calendarPreview.map(
                    (date, index) => {
                      const entriesForDate =
                        upcomingSchedule.filter(
                          (entry) =>
                            entry.schedule_date ===
                            date,
                        );

                      return (
                        <button
                          type="button"
                          key={date}
                          onClick={() =>
                            router.push(
                              "/calendar",
                            )
                          }
                          className={`min-h-[92px] rounded-[17px] p-3 text-left transition active:scale-[0.98] ${
                            index === 0
                              ? "bg-[#111820] text-white"
                              : "bg-neutral-50 text-neutral-900"
                          }`}
                        >
                          <p
                            className={`text-[10px] font-semibold uppercase tracking-[0.08em] ${
                              index === 0
                                ? "text-neutral-400"
                                : "text-neutral-400"
                            }`}
                          >
                            {formatDate(
                              date,
                              language,
                              {
                                weekday: "short",
                              },
                            )}
                          </p>

                          <p className="mt-2 text-[22px] font-bold leading-none tracking-[-0.04em]">
                            {new Date(
                              `${date}T00:00:00`,
                            ).getDate()}
                          </p>

                          <div className="mt-2.5 flex flex-wrap gap-1">
                            {entriesForDate.map(
                              (entry) => (
                                <span
                                  key={
                                    entry.id
                                  }
                                  className={`rounded-full px-2 py-1 text-[9px] font-semibold ${
                                    index === 0
                                      ? "bg-white/10 text-white"
                                      : "bg-white text-neutral-600"
                                  }`}
                                >
                                  {
                                    entry.service_time
                                  }
                                </span>
                              ),
                            )}
                          </div>
                        </button>
                      );
                    },
                  )}
                </div>
              )}
            </div>
          </section>
        </div>
      </main>

      {/* =====================================================
          MORE SHEET
      ====================================================== */}
      {moreOpen && (
        <>
          <button
            type="button"
            aria-label={
              isRu
                ? "Закрыть меню"
                : "Menü schließen"
            }
            onClick={() => setMoreOpen(false)}
            className="sheet-backdrop fixed inset-0 z-40 bg-black/20 backdrop-blur-[2px]"
          />

          <div
            className="sheet-panel fixed inset-x-0 bottom-0 z-50 px-3 pb-3"
            style={{
              transform: moreDrag ? `translateY(${moreDrag}px)` : undefined,
              transition: moreStartY.current === null ? "transform 300ms var(--ease-spring)" : "none",
            }}
          >
            <div className="mx-auto flex max-h-[calc(100dvh-1.5rem)] max-w-[430px] flex-col overflow-hidden rounded-[28px] border border-[#e2e5e8] bg-white shadow-[0_-12px_40px_rgba(17,24,32,0.16)]">
              <div
                className="flex shrink-0 touch-none items-center justify-between border-b border-[#eceef0] px-5 py-4"
                onPointerDown={(e) => {
                  if ((e.target as HTMLElement).closest("button")) return;
                  moreStartY.current = e.clientY;
                  e.currentTarget.setPointerCapture(e.pointerId);
                }}
                onPointerMove={(e) => {
                  if (moreStartY.current === null) return;
                  setMoreDrag(Math.max(0, e.clientY - moreStartY.current));
                }}
                onPointerUp={() => {
                  if (moreStartY.current === null) return;
                  moreStartY.current = null;
                  if (moreDrag > 110) {
                    setMoreOpen(false);
                    setEditMenu(false);
                  }
                  setMoreDrag(0);
                }}
                onPointerCancel={() => {
                  moreStartY.current = null;
                  setMoreDrag(0);
                }}
              >
                <div>
                  <p className="text-[18px] font-bold tracking-[-0.02em] text-[#111820]">
                    {isRu
                      ? "Ещё"
                      : "Mehr"}
                  </p>

                  <p className="mt-0.5 text-[13px] text-[#7a8490]">
                    {isRu
                      ? "Все разделы TLight"
                      : "Weitere Bereiche"}
                  </p>
                </div>

                <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setEditMenu((v) => !v)}
                  className={`flex h-10 items-center gap-1.5 rounded-full px-3.5 text-[13px] font-semibold ${
                    editMenu ? "bg-[#ffc93c] text-[#1b2431]" : "bg-[#f3f4f5] text-[#4e5966]"
                  }`}
                >
                  {editMenu ? <Check size={16} /> : <ArrowUpDown size={16} />}
                  {editMenu ? (isRu ? "Готово" : "Fertig") : isRu ? "Порядок" : "Ordnen"}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setMoreOpen(false);
                    setEditMenu(false);
                  }}
                  className="flex h-10 w-10 items-center justify-center rounded-full bg-[#f3f4f5] text-[#4e5966]"
                  aria-label={
                    isRu
                      ? "Закрыть"
                      : "Schließen"
                  }
                >
                  <X size={19} />
                </button>
                </div>
              </div>

              {editMenu && (
                <p className="shrink-0 px-5 pb-1 pt-3 text-[12px] text-[#7a8490]">
                  {isRu
                    ? "Поставь наверх то, чем пользуешься чаще всего. Порядок виден только тебе."
                    : "Setze oben, was du am häufigsten nutzt. Die Reihenfolge sieht nur du."}
                </p>
              )}

              <div className="grid min-h-0 flex-1 grid-cols-1 content-start gap-2 overflow-y-auto p-3">
                {orderedItems.map((item, pos) => {
                  const Icon = item.icon;

                  return (
                    <button
                      type="button"
                      key={item.href}
                      onClick={() => {
                        if (editMenu) return;
                        setMoreOpen(false);
                        router.push(item.href);
                      }}
                      className="flex min-h-[68px] items-center gap-3 rounded-[18px] bg-[#f6f7f7] px-4 py-3 text-left transition active:scale-[0.98]"
                    >
                      <div
                        className={
                          BRAND_BY_HREF[item.href]
                            ? "relative flex h-10 w-10 shrink-0 items-center justify-center"
                            : "relative flex h-10 w-10 shrink-0 items-center justify-center rounded-[13px] bg-white text-[#303b48] shadow-sm"
                        }
                      >
                        {BRAND_BY_HREF[item.href] ? (
                          <BrandIcon kind={BRAND_BY_HREF[item.href]} size={40} />
                        ) : (
                          <Icon size={19} />
                        )}

                        {item.href.startsWith("/availability") && reminder.needed && (
                          <ReminderDot className="-right-0.5 -top-0.5" />
                        )}

                        {item.href === "/birthdays" &&
                          myTeenBirthdays.length > 0 && (
                            <ReminderDot className="-right-0.5 -top-0.5" />
                          )}

                        {item.href === "/work" && workNew.unread && (
                          <ReminderDot className="-right-0.5 -top-0.5" />
                        )}

                        {item.href === "/rsvp" && pendingMarks.length > 0 && (
                          <ReminderDot className="-right-0.5 -top-0.5" />
                        )}

                        {item.href === "/trips" && tripsReminder.needed && (
                          <ReminderDot className="-right-0.5 -top-0.5" />
                        )}
                      </div>

                      <div className="min-w-0 flex-1">
                        <p className="break-words text-[15px] font-semibold leading-tight text-[#202a35]">
                          {item.label}
                        </p>

                        <p className="mt-0.5 break-words text-[11px] leading-snug text-[#8a939d]">
                          {item.description}
                        </p>
                      </div>

                      {editMenu && (
                        <div className="flex shrink-0 flex-col gap-1">
                          <span
                            role="button"
                            aria-label={isRu ? "Выше" : "Nach oben"}
                            onClick={(e) => {
                              e.stopPropagation();
                              moveItem(item.href, -1);
                            }}
                            className={`flex h-8 w-9 items-center justify-center rounded-[10px] bg-white shadow-sm ${pos === 0 ? "opacity-30" : "text-[#1b2431]"}`}
                          >
                            <ChevronUp size={17} />
                          </span>
                          <span
                            role="button"
                            aria-label={isRu ? "Ниже" : "Nach unten"}
                            onClick={(e) => {
                              e.stopPropagation();
                              moveItem(item.href, 1);
                            }}
                            className={`flex h-8 w-9 items-center justify-center rounded-[10px] bg-white shadow-sm ${pos === orderedItems.length - 1 ? "opacity-30" : "text-[#1b2431]"}`}
                          >
                            <ChevronDown size={17} />
                          </span>
                        </div>
                      )}
                    </button>
                  );
                })}
              </div>

              {editMenu && menuOrder.length > 0 && (
                <div className="shrink-0 px-5 pb-1">
                  <button
                    type="button"
                    onClick={() => saveMenuOrder([])}
                    className="flex min-h-[40px] w-full items-center justify-center text-[13px] font-semibold text-[#9a6b00]"
                  >
                    {isRu ? "Вернуть порядок по умолчанию" : "Standardreihenfolge wiederherstellen"}
                  </button>
                </div>
              )}

              <div className="shrink-0 border-t border-[#eceef0] px-5 py-3">
                <button
                  type="button"
                  onClick={() => {
                    setMoreOpen(false);
                    router.push("/settings");
                  }}
                  className="flex min-h-[48px] w-full items-center justify-center text-[13px] font-semibold text-[#687585]"
                >
                  {isRu
                    ? "Настройки аккаунта"
                    : "Kontoeinstellungen"}
                </button>
              </div>
            </div>
          </div>
        </>
      )}
    </>
  );
}

function MoreIcon({
  size = 20,
}: {
  size?: number;
}) {
  return (
    <span
      className="flex items-center justify-center gap-[3px]"
      style={{
        width: size,
        height: size,
      }}
    >
      <span className="h-[3px] w-[3px] rounded-full bg-current" />
      <span className="h-[3px] w-[3px] rounded-full bg-current" />
      <span className="h-[3px] w-[3px] rounded-full bg-current" />
    </span>
  );
}

function SettingsIcon({
  size = 20,
}: {
  size?: number;
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M12 15.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7Z" />
      <path d="M19.4 15a1.7 1.7 0 0 0 .34 1.88l.06.06-1.7 1.7-.06-.06a1.7 1.7 0 0 0-1.88-.34 1.7 1.7 0 0 0-1.02 1.55V20h-2.4v-.21a1.7 1.7 0 0 0-1.02-1.55 1.7 1.7 0 0 0-1.88.34l-.06.06-1.7-1.7.06-.06A1.7 1.7 0 0 0 8.5 15a1.7 1.7 0 0 0-1.55-1.02H6.7v-2.4h.25A1.7 1.7 0 0 0 8.5 10a1.7 1.7 0 0 0-.34-1.88L8.1 8.06l1.7-1.7.06.06a1.7 1.7 0 0 0 1.88.34 1.7 1.7 0 0 0 1.02-1.55V5h2.4v.21a1.7 1.7 0 0 0 1.02 1.55 1.7 1.7 0 0 0 1.88-.34l.06-.06 1.7 1.7-.06.06A1.7 1.7 0 0 0 19.4 10a1.7 1.7 0 0 0 1.55 1.02h.25v2.4h-.25A1.7 1.7 0 0 0 19.4 15Z" />
    </svg>
  );
}
/* Особые иконки (буква T + знак раздела) для трёх важных страниц в меню "Ещё" */
type BrandKind = "camp" | "bible" | "plus";

const BRAND_BY_HREF: Record<string, BrandKind> = {
  "/camps": "camp",
  "/bible-challenge": "bible",
  "/teenie-plus": "plus",
};

function BrandIcon({ kind, size = 40 }: { kind: BrandKind; size?: number }) {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, "");
  const bg = "bg" + uid;
  const dk = "dk" + uid;
  const yl = "yl" + uid;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 100 100"
      role="img"
      aria-hidden="true"
      style={{ filter: "drop-shadow(0 1px 2px rgba(27,36,49,0.18))" }}
    >
      <defs>
        <linearGradient id={bg} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ffffff" />
          <stop offset="1" stopColor="#f3f1ea" />
        </linearGradient>
        <linearGradient id={dk} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#2f394b" />
          <stop offset="1" stopColor="#1B2431" />
        </linearGradient>
        <linearGradient id={yl} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#FFD35C" />
          <stop offset="1" stopColor="#FFB82E" />
        </linearGradient>
      </defs>

      <rect x="1" y="1" width="98" height="98" rx="27" fill={`url(#${bg})`} stroke="#e6e2d6" strokeWidth="1.5" />

      {/* T: жёлтая планка справа, тёмная буква поверх */}
      <rect x="40" y="22" width="44" height="18" rx="9" fill={`url(#${yl})`} />
      <rect x="15" y="22" width="42" height="18" rx="9" fill={`url(#${dk})`} />
      <rect x="35" y="22" width="19" height="58" rx="9.5" fill={`url(#${dk})`} />

      {kind === "camp" && (
        <g>
          <path d="M58 91 L75 62 L92 91 Z" fill={`url(#${dk})`} strokeLinejoin="round" stroke={`url(#${dk})`} strokeWidth="3" />
          <path d="M69 91 L75 80 L81 91 Z" fill={`url(#${yl})`} />
          <path d="M75 62 V50" stroke="#1B2431" strokeWidth="2.4" strokeLinecap="round" />
          <path d="M75.5 50.5 L86 54 L75.5 58 Z" fill={`url(#${yl})`} />
        </g>
      )}

      {kind === "bible" && (
        <g>
          <path d="M57 68 Q67 64 75 69 V88 Q67 83 57 87 Z" fill={`url(#${dk})`} strokeLinejoin="round" stroke={`url(#${dk})`} strokeWidth="2" />
          <path d="M93 68 Q83 64 75 69 V88 Q83 83 93 87 Z" fill={`url(#${dk})`} strokeLinejoin="round" stroke={`url(#${dk})`} strokeWidth="2" />
          <rect x="83" y="71" width="3" height="11" rx="1.2" fill="#FFC93C" />
          <rect x="79.5" y="74.5" width="10" height="3" rx="1.2" fill="#FFC93C" />
          <path d="M55 92 Q75 99 95 92" fill="none" stroke="#FFC93C" strokeWidth="3" strokeLinecap="round" />
        </g>
      )}

      {kind === "plus" && (
        <g>
          <rect x="70" y="62" width="11" height="30" rx="4.5" fill={`url(#${yl})`} />
          <rect x="60.5" y="71.5" width="30" height="11" rx="4.5" fill={`url(#${yl})`} />
          <path d="M84 57 L88 52" stroke="#FFC93C" strokeWidth="2.6" strokeLinecap="round" />
          <path d="M90 63 L95 61" stroke="#FFC93C" strokeWidth="2.6" strokeLinecap="round" />
          <path d="M77 54 L78 49" stroke="#FFC93C" strokeWidth="2.6" strokeLinecap="round" />
        </g>
      )}
    </svg>
  );
}