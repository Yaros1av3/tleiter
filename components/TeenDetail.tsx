"use client";

import {
  Compass,
  Copy,
  Crown,
  Flame,
  Gift,
  Heart,
  KeyRound,
  Lock,
  Shield,
  Sprout,
  Star,
  Trash2,
  Trophy,
  Unlock,
  X,
  Zap,
  BookOpen,
  type LucideIcon,
} from "lucide-react";
import { useState } from "react";
import { Minus, Plus, RotateCcw } from "lucide-react";

import { useToast } from "@/components/ToastProvider";
import { bcCall } from "@/lib/bcAdminClient";
import { ACHIEVEMENTS, computeStats, levelOf } from "@/lib/teensProgress";

export type Stats = {
  total: number;
  streak: number;
  best: number;
  alive: boolean;
  xp: number;
};

export type Award = {
  id: number;
  title_de: string | null;
  title_ru: string | null;
  note: string | null;
  icon: string;
  given_by_name: string | null;
  created_at: string;
};

export type Teen = {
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

export type Overview = {
  me: { isAdmin: boolean; memberId: number | null };
  today: string;
  season: { id: number; title_ru: string; title_de: string } | null;
  teensInBase: number;
  participants: Teen[];
  lessonsChart: { date: string; count: number; rsvp: number }[];
};

export const NAVY = "#1B2431";
export const YELLOW = "#FFC93C";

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
export function fullName(t: Teen) {
  return `${t.first_name} ${t.last_name}`.trim() || t.nickname;
}

function initials(t: Teen) {
  return (
    `${t.first_name[0] ?? ""}${t.last_name[0] ?? ""}`.toUpperCase() ||
    t.nickname.slice(0, 2).toUpperCase()
  );
}

export function daysSince(iso: string | null) {
  if (!iso) return null;
  return Math.floor((Date.now() - new Date(iso).getTime()) / DAY);
}

export function shortDate(date: string, ru: boolean) {
  return new Date(`${date}T12:00:00`).toLocaleDateString(
    ru ? "ru-RU" : "de-DE",
    { day: "2-digit", month: "2-digit" },
  );
}

export function Avatar({ teen, size = 44 }: { teen: Teen; size?: number }) {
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


/* ============================================================
 * Карточка подростка: уровень, посещаемость, награды, пароль, доступ
 * ============================================================ */

export function TeenDetailSheet({
  teen,
  isRu,
  isAdmin,
  today,
  seasonTitle,
  autoAward,
  onClose,
  onChanged,
}: {
  teen: Teen;
  isRu: boolean;
  isAdmin: boolean;
  today: string;
  seasonTitle: string | null;
  autoAward?: boolean;
  onClose: () => void;
  onChanged: () => void;
}) {
  const toast = useToast();
  const t = (ru: string, de: string) => (isRu ? ru : de);

  const [busy, setBusy] = useState(false);
  const [awardFor, setAwardFor] = useState<Teen | null>(autoAward ? teen : null);
  const [awardForm, setAwardForm] = useState({ title_ru: "", title_de: "", note: "", icon: "star" });
  const [confirmReset, setConfirmReset] = useState<Teen | null>(null);
  const [newPassword, setNewPassword] = useState<{ teen: Teen; password: string } | null>(null);
  const [confirmBlock, setConfirmBlock] = useState<Teen | null>(null);
  const [restoreN, setRestoreN] = useState(1);

  async function load() {
    onChanged();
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

  async function doRestore(dates: string[]) {
    if (dates.length === 0) return;
    setBusy(true);
    const { ok } = await bcCall("POST", "/api/teens-attendance", {
      restore: true,
      participant_id: teen.id,
      dates,
      service: teen.service,
    });
    setBusy(false);

    if (!ok) {
      toast.error(t("Не удалось восстановить серию.", "Serie konnte nicht wiederhergestellt werden."));
      return;
    }

    toast.success(t("Серия восстановлена.", "Serie wiederhergestellt."));
    setRestoreN(1);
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

  return (
    <>
      <div
        className="fixed inset-0 z-[100] flex items-end justify-center bg-black/40 p-0 backdrop-blur-sm sm:items-center sm:p-4"
        onMouseDown={(event) => {
          if (event.target === event.currentTarget) onClose();
        }}
      >
        <div className="max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-t-[28px] bg-white shadow-2xl sm:rounded-2xl">
          <DetailBody
            teen={teen}
            isRu={isRu}
            isAdmin={isAdmin}
            today={today}
            seasonTitle={seasonTitle}
            onClose={onClose}
            onReset={() => setConfirmReset(teen)}
            onBlock={() => setConfirmBlock(teen)}
            onAward={() => setAwardFor(teen)}
            onDeleteAward={deleteAward}
            restoreN={restoreN}
            setRestoreN={setRestoreN}
            onRestore={doRestore}
            busy={busy}
          />
        </div>
      </div>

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
    </>
  );
}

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
  restoreN,
  setRestoreN,
  onRestore,
  busy,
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
  restoreN: number;
  setRestoreN: (n: number) => void;
  onRestore: (dates: string[]) => void;
  busy: boolean;
}) {
  const t = (ru: string, de: string) => (isRu ? ru : de);
  const lvl = levelOf(teen.stats.xp);
  const LevelIcon = ICONS[lvl.current.icon] ?? Star;

  const attendedSet = new Set(teen.attended);
  const recent = teen.lessonDates.slice(-12);
  const missed = teen.lessonDates.filter((d) => d <= today && !attendedSet.has(d)).slice(-12).reverse();
  const nRestore = Math.min(Math.max(1, restoreN), Math.max(1, missed.length));
  const restoreDates = missed.slice(0, nRestore);
  const afterStats = computeStats([...teen.attended, ...restoreDates], teen.lessonDates, today);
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

        {/* award: заметная кнопка */}
        <button
          type="button"
          onClick={onAward}
          className="flex h-12 w-full items-center justify-center gap-2 rounded-2xl text-[15px] font-bold"
          style={{ background: YELLOW, color: NAVY }}
        >
          <Gift size={18} />
          {t("Выдать награду", "Auszeichnung vergeben")}
        </button>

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

        {/* восстановить серию */}
        {missed.length > 0 && (
          <div className="rounded-2xl border border-[#e9e3d3] bg-[#FAF8F3] p-4">
            <h3 className="flex items-center gap-2 text-sm font-semibold">
              <RotateCcw size={15} />
              {t("Восстановить серию", "Serie wiederherstellen")}
            </h3>
            <p className="mt-1 text-xs leading-5 text-neutral-500">
              {t(
                "Засчитать подростку последние пропущенные уроки как «был». Они появятся в его посещаемости.",
                "Die letzten verpassten Unterrichte als „anwesend“ zählen. Sie erscheinen in der Anwesenheit.",
              )}
            </p>

            <div className="mt-3 flex items-center justify-between gap-3">
              <span className="text-[13px] font-semibold">{t("Сколько уроков засчитать", "Wie viele Unterrichte")}</span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setRestoreN(Math.max(1, nRestore - 1))}
                  className="flex h-10 w-10 items-center justify-center rounded-full border border-neutral-300 bg-white"
                  aria-label="-"
                >
                  <Minus size={16} />
                </button>
                <span className="w-8 text-center text-lg font-bold">{nRestore}</span>
                <button
                  type="button"
                  onClick={() => setRestoreN(Math.min(missed.length, nRestore + 1))}
                  className="flex h-10 w-10 items-center justify-center rounded-full border border-neutral-300 bg-white"
                  aria-label="+"
                >
                  <Plus size={16} />
                </button>
              </div>
            </div>

            <div className="mt-3 flex flex-wrap gap-1.5">
              {restoreDates.map((date) => (
                <span key={date} className="rounded-lg bg-white px-2 py-1 text-[11px] font-semibold ring-1 ring-[#e9e3d3]">
                  {shortDate(date, isRu)}
                </span>
              ))}
            </div>

            <p className="mt-3 text-[13px]">
              {t("Серия", "Serie")}: <b>{teen.stats.streak}</b> → <b>{afterStats.streak}</b>
            </p>

            <button
              type="button"
              disabled={busy}
              onClick={() => {
                if (window.confirm(t(`Засчитать уроков: ${nRestore}?`, `Unterrichte zählen: ${nRestore}?`))) onRestore(restoreDates);
              }}
              className="mt-3 flex h-12 w-full items-center justify-center rounded-2xl text-[14px] font-bold disabled:opacity-50"
              style={{ background: NAVY, color: YELLOW }}
            >
              {t("Засчитать как «был»", "Als „anwesend“ zählen")}
            </button>
          </div>
        )}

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