"use client";

import { useState } from "react";
import { Check, Eye, EyeOff, Moon, ScrollText, Sun, Swords, Vote } from "lucide-react";

import { useTick, type Lang } from "@/lib/gamesClient";
import { GameAvatar, PlayerChip } from "@/components/games/GameParts";

export type MafiaPlayer = { id: number; nickname: string; avatar: string | null; alive: boolean; role: string | null };
export type MafiaViewData = {
  serverNow: number;
  room: { code: string; type: "mafia"; status: string; host: string | null };
  phase: "lobby" | "roles" | "night" | "day" | "vote" | "over";
  me: { id: number; nickname: string; avatar: string | null } | null;
  round: number;
  deadlineAt: number | null;
  announce: { kind: "killed" | "saved" | "quiet" | "executed" | "noexec"; nickname?: string; role?: string } | null;
  winner: "traitors" | "disciples" | null;
  players: MafiaPlayer[];
  config: { prophet: boolean; healer: boolean };
  mine?: { role: string | null; alive: boolean; check: { round: number; nickname: string; traitor: boolean } | null; mates: string[]; nightDone: boolean; voted: boolean; canSelfHeal?: boolean };
  nightDone?: number;
  voteDone?: number;
  aliveCount?: number;
  roles?: Record<string, string | null>;
  nightPicks?: Record<string, number>;
  votePicks?: Record<string, number>;
  manual?: boolean;
};

const ROLE = {
  ru: {
    traitor: { name: "Предатель", text: "Ты один из предателей, как Иуда среди учеников. Ночью вы вместе выбираете, кого убрать. Днём притворяйся верным учеником." },
    disciple: { name: "Ученик", text: "Ты верный ученик. Днём слушай всех, ищи предателей и голосуй." },
    prophet: { name: "Пророк", text: "Каждую ночь ты можешь узнать, предатель ли выбранный игрок. Используй это умно и не выдавай себя." },
    healer: { name: "Целитель", text: "Каждую ночь ты можешь спасти одного игрока. Себя можно спасти только один раз за игру. Если предатели выберут того, кого ты спасаешь, он выживет." },
  },
  de: {
    traitor: { name: "Verräter", text: "Du bist einer der Verräter, wie Judas unter den Jüngern. Nachts wählt ihr zusammen ein Opfer. Tagsüber tust du so, als wärst du treu." },
    disciple: { name: "Jünger", text: "Du bist ein treuer Jünger. Tagsüber hörst du zu, suchst die Verräter und stimmst ab." },
    prophet: { name: "Prophet", text: "Jede Nacht kannst du prüfen, ob ein Spieler ein Verräter ist. Nutze das klug und verrate dich nicht." },
    healer: { name: "Heiler", text: "Jede Nacht kannst du einen Spieler retten. Dich selbst nur einmal pro Spiel. Wählen die Verräter ihn, überlebt er." },
  },
} as const;

const TX = {
  ru: {
    yourRole: "Твоя роль",
    secret: "Никому не показывай экран",
    teammates: "Другие предатели",
    night: "Наступила ночь",
    nightSub: "Город засыпает",
    day: "Наступил день",
    vote: "Голосование",
    voteSub: "Кого изгнать? Выбери игрока.",
    pickKill: "Кого убрать этой ночью?",
    pickSave: "Кого спасти этой ночью?",
    pickCheck: "Кого проверить?",
    pickPray: "Помолись за кого-нибудь, пока город спит",
    confirm: "Подтвердить",
    skipVote: "Никого не изгонять",
    skipped: "Ты проголосовал за то, чтобы никого не изгонять.",
    pult: "Пульт ведущего",
    showAll: "Показать роли и выборы",
    hideAll: "Скрыть роли и выборы",
    waiting: "ещё не выбрал",
    skipWord: "никого",
    manualHint: "Ты ведёшь игру сам: говори «ночь», «день», «голосование» и нажимай кнопки внизу.",
    healLeft: "Себя можно спасти один раз",
    done: "Выбор сделан",
    waitNight: "Ждём остальных",
    dead: "Ты выбыл. Наблюдай за игрой.",
    killed: (n: string, r: string) => `Этой ночью предатели убрали игрока ${n}. Он был: ${r}.`,
    saved: "Предатели выбрали жертву, но целитель спас её. Никто не погиб.",
    quiet: "Ночь прошла тихо. Никто не погиб.",
    executed: (n: string, r: string) => `Город изгнал игрока ${n}. Он был: ${r}.`,
    noexec: "Голоса разделились. Никого не изгнали.",
    discuss: "Обсуждение: кто ведёт себя подозрительно?",
    checkResult: (n: string, tr: boolean) => `Ночью ты проверил игрока ${n}: ${tr ? "он предатель" : "он не предатель"}.`,
    winT: "Победили предатели",
    winD: "Победили ученики",
    roles: "Кто кем был",
    alive: "Живы",
    peek: "Показать роли (только ведущему)",
    hide: "Скрыть роли",
    round: "Раунд",
    ready: "Роли розданы. Скоро наступит ночь.",
    lobby: "Ты в игре. Ждём, пока ведущий начнёт.",
    chosen: "Ночью выбрали",
  },
  de: {
    yourRole: "Deine Rolle",
    secret: "Zeig niemandem deinen Bildschirm",
    teammates: "Weitere Verräter",
    night: "Es wird Nacht",
    nightSub: "Die Stadt schläft ein",
    day: "Es wird Tag",
    vote: "Abstimmung",
    voteSub: "Wen verbannen? Wähle einen Spieler.",
    pickKill: "Wen beseitigt ihr heute Nacht?",
    pickSave: "Wen rettest du heute Nacht?",
    pickCheck: "Wen prüfst du?",
    pickPray: "Bete für jemanden, während die Stadt schläft",
    confirm: "Bestätigen",
    skipVote: "Niemanden verbannen",
    skipped: "Du hast dafür gestimmt, niemanden zu verbannen.",
    pult: "Pult der Leitung",
    showAll: "Rollen und Wahlen zeigen",
    hideAll: "Rollen und Wahlen verbergen",
    waiting: "noch nicht gewählt",
    skipWord: "niemand",
    manualHint: "Du leitest selbst: sag „Nacht“, „Tag“, „Abstimmung“ und tippe die Knöpfe unten.",
    healLeft: "Dich selbst kannst du einmal retten",
    done: "Auswahl gespeichert",
    waitNight: "Wir warten auf die anderen",
    dead: "Du bist raus. Schau dem Spiel zu.",
    killed: (n: string, r: string) => `Diese Nacht haben die Verräter ${n} beseitigt. Rolle: ${r}.`,
    saved: "Die Verräter haben ein Opfer gewählt, aber der Heiler hat es gerettet. Niemand ist gestorben.",
    quiet: "Die Nacht war ruhig. Niemand ist gestorben.",
    executed: (n: string, r: string) => `Die Stadt hat ${n} verbannt. Rolle: ${r}.`,
    noexec: "Die Stimmen waren geteilt. Niemand wurde verbannt.",
    discuss: "Diskussion: Wer verhält sich verdächtig?",
    checkResult: (n: string, tr: boolean) => `Du hast ${n} geprüft: ${tr ? "Verräter" : "kein Verräter"}.`,
    winT: "Die Verräter haben gewonnen",
    winD: "Die Jünger haben gewonnen",
    roles: "Wer war wer",
    alive: "Am Leben",
    peek: "Rollen anzeigen (nur Leitung)",
    hide: "Rollen verbergen",
    round: "Runde",
    ready: "Rollen verteilt. Gleich wird es Nacht.",
    lobby: "Du bist dabei. Wir warten auf den Start.",
    chosen: "Nachts gewählt",
  },
};

const roleName = (lang: Lang, r: string | null | undefined) => (r && r in ROLE[lang] ? ROLE[lang][r as keyof (typeof ROLE)["ru"]].name : "");

function Announce({ v, lang }: { v: MafiaViewData; lang: Lang }) {
  const t = TX[lang];
  const a = v.announce;
  if (!a) return null;
  const text =
    a.kind === "killed" ? t.killed(a.nickname ?? "", roleName(lang, a.role))
    : a.kind === "executed" ? t.executed(a.nickname ?? "", roleName(lang, a.role))
    : a.kind === "saved" ? t.saved
    : a.kind === "quiet" ? t.quiet
    : t.noexec;
  return (
    <div className="rounded-3xl bg-white p-5 ring-1 ring-[#ece6d3]">
      <p className="text-lg font-bold leading-snug text-[#1b2431]">{text}</p>
    </div>
  );
}

function Timer({ v, now, big }: { v: MafiaViewData; now: () => number; big?: boolean }) {
  if (!v.deadlineAt) return null;
  const left = Math.max(0, Math.ceil((v.deadlineAt - now()) / 1000));
  const m = Math.floor(left / 60);
  const s = String(left % 60).padStart(2, "0");
  return <span className={"font-extrabold tabular-nums text-[#1b2431] " + (big ? "text-5xl" : "text-lg")}>{m}:{s}</span>;
}

function Picker({
  v, lang, prompt, onPick, allowSelf, label, onSkip, skipLabel, hint,
}: {
  v: MafiaViewData; lang: Lang; prompt: string; onPick: (id: number) => void; allowSelf: boolean; label: string; onSkip?: () => void; skipLabel?: string; hint?: string;
}) {
  const t = TX[lang];
  const [sel, setSel] = useState<number | null>(null);
  const list = v.players.filter((p) => p.alive && (allowSelf || p.id !== v.me?.id));
  return (
    <div>
      <p className="text-lg font-extrabold text-[#1b2431]">{prompt}</p>
      {hint && <p className="mt-1 text-[13px] text-[#7a7466]">{hint}</p>}
      <div className="mt-3 grid gap-2">
        {list.map((p) => (
          <button
            key={p.id}
            type="button"
            onClick={() => setSel(p.id)}
            className={"flex items-center gap-3 rounded-2xl px-3 py-2.5 text-left ring-2 transition-colors duration-500 " + (sel === p.id ? "bg-[#ffc93c] ring-[#1b2431]" : "bg-white ring-[#ece6d3]")}
          >
            <GameAvatar avatar={p.avatar} size={36} />
            <span className="min-w-0 flex-1 truncate text-[16px] font-bold text-[#1b2431]">{p.nickname}</span>
            {sel === p.id && <Check size={18} />}
          </button>
        ))}
      </div>
      <button
        type="button"
        disabled={sel === null}
        onClick={() => sel !== null && onPick(sel)}
        className="mt-4 h-12 w-full rounded-full bg-[#1b2431] text-[15px] font-bold text-[#ffc93c] transition-opacity duration-500 disabled:opacity-40"
      >
        {label || t.confirm}
      </button>
      {onSkip && (
        <button type="button" onClick={onSkip} className="mt-2 h-12 w-full rounded-full bg-white text-[15px] font-bold text-[#1b2431] ring-1 ring-[#e2dcc8]">
          {skipLabel}
        </button>
      )}
    </div>
  );
}

export default function MafiaView({
  v, now, lang, host, onNight, onVote,
}: {
  v: MafiaViewData; now: () => number; lang: Lang; host: boolean; onNight?: (id: number) => void; onVote?: (id: number) => void;
}) {
  useTick(500);
  const t = TX[lang];
  const [peek, setPeek] = useState(false);
  const mine = v.mine;
  const role = mine?.role ?? null;
  const roleInfo = role && role in ROLE[lang] ? ROLE[lang][role as keyof (typeof ROLE)["ru"]] : null;
  const aliveList = v.players.filter((p) => p.alive);

  /* ---------- лобби ---------- */
  if (v.phase === "lobby") {
    if (host) return null;
    return (
      <div className="py-8 text-center">
        <GameAvatar avatar={v.me?.avatar ?? null} size={72} />
        <p className="mt-4 text-[15px] font-semibold text-[#5b5a50]">{v.me?.nickname}</p>
        <p className="mt-3 text-[15px] text-[#7a7466]">{t.lobby}</p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          {v.players.map((p) => <PlayerChip key={p.id} nickname={p.nickname} avatar={p.avatar} />)}
        </div>
      </div>
    );
  }

  /* ---------- экран ведущего (бимер) ---------- */
  if (host) {
    const nameOf = (id: number | undefined) => v.players.find((p) => p.id === id)?.nickname ?? "";
    const rolesPanel = v.roles && (
      <div className="mt-5">
        <button type="button" onClick={() => setPeek(!peek)} className="flex w-full items-center justify-center gap-2 rounded-full bg-[#1b2431] px-4 py-3 text-[14px] font-bold text-[#ffc93c]">
          {peek ? <EyeOff size={16} /> : <Eye size={16} />}
          {peek ? t.hideAll : t.showAll}
        </button>
        {peek && (
          <div className="mt-3 space-y-1.5">
            <p className="text-[12px] font-bold uppercase tracking-[0.14em] text-[#9a6b00]">{t.pult}</p>
            {v.players.map((p) => {
              const r = v.roles![p.id];
              const pick = v.phase === "night" ? v.nightPicks?.[p.id] : v.phase === "vote" ? v.votePicks?.[p.id] : undefined;
              const pickText = !p.alive ? "" : v.phase !== "night" && v.phase !== "vote" ? "" : pick === undefined ? t.waiting : pick === 0 ? t.skipWord : nameOf(pick);
              return (
                <div key={p.id} className={"flex items-center gap-2.5 rounded-2xl bg-white px-3 py-2 ring-1 ring-[#ece6d3] " + (p.alive ? "" : "opacity-50")}>
                  <GameAvatar avatar={p.avatar} size={30} dim={!p.alive} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[14px] font-bold text-[#1b2431]">{p.nickname}</p>
                    {pickText && <p className={"truncate text-[12px] " + (pick === undefined ? "text-[#a09a88]" : "font-semibold text-[#1b2431]")}>{pick === undefined ? pickText : "→ " + pickText}</p>}
                  </div>
                  <span className={"shrink-0 text-[12px] font-bold " + (r === "traitor" ? "text-[#b94a3e]" : "text-[#2f7d5b]")}>{roleName(lang, r)}</span>
                </div>
              );
            })}
          </div>
        )}
      </div>
    );

    const playersRow = (
      <div className="mt-4 flex flex-wrap gap-2">
        {v.players.map((p) => <PlayerChip key={p.id} nickname={p.nickname} avatar={p.avatar} dim={!p.alive} />)}
      </div>
    );

    if (v.phase === "over") {
      return (
        <div className="py-4 text-center">
          <h2 className="text-4xl font-extrabold text-[#1b2431] md:text-6xl">{v.winner === "traitors" ? t.winT : t.winD}</h2>
          <div className="mx-auto mt-6 max-w-xl"><Announce v={v} lang={lang} /></div>
          <h3 className="mt-8 text-[13px] font-bold uppercase tracking-[0.14em] text-[#9a6b00]">{t.roles}</h3>
          <div className="mx-auto mt-3 grid max-w-2xl gap-2 text-left sm:grid-cols-2">
            {v.players.map((p) => (
              <div key={p.id} className="flex items-center gap-3 rounded-2xl bg-white px-3 py-2 ring-1 ring-[#ece6d3]">
                <GameAvatar avatar={p.avatar} size={34} dim={!p.alive} />
                <span className="min-w-0 flex-1 truncate font-bold text-[#1b2431]">{p.nickname}</span>
                <span className={"text-[13px] font-bold " + (p.role === "traitor" ? "text-[#b94a3e]" : "text-[#2f7d5b]")}>{roleName(lang, p.role)}</span>
              </div>
            ))}
          </div>
        </div>
      );
    }

    const head =
      v.phase === "roles" ? { icon: ScrollText, title: t.ready, sub: "" }
      : v.phase === "night" ? { icon: Moon, title: t.night, sub: t.nightSub }
      : v.phase === "day" ? { icon: Sun, title: t.day, sub: t.discuss }
      : { icon: Vote, title: t.vote, sub: t.voteSub };
    const Icon = head.icon;
    const done = v.phase === "night" ? v.nightDone : v.phase === "vote" ? v.voteDone : null;

    return (
      <div className="py-4">
        <div className="text-center">
          <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-[#1b2431] text-[#ffc93c] md:h-20 md:w-20"><Icon size={30} /></span>
          <p className="mt-3 text-[13px] font-bold uppercase tracking-[0.14em] text-[#9a6b00]">{t.round} {v.round}</p>
          <h2 className="mt-1 text-3xl font-extrabold text-[#1b2431] md:text-6xl">{head.title}</h2>
          {head.sub && <p className="mt-2 text-xl text-[#5b5a50] md:text-2xl">{head.sub}</p>}
          <div className="mt-4"><Timer v={v} now={now} big /></div>
          {done !== null && <p className="mt-2 text-xl font-bold text-[#1b2431]">{done} / {v.aliveCount}</p>}
        </div>
        {v.announce && <div className="mx-auto mt-5 max-w-2xl text-center md:text-xl"><Announce v={v} lang={lang} /></div>}
        {v.phase === "roles" && <p className="mx-auto mt-4 max-w-md text-center text-[14px] text-[#5b5a50]">{t.manualHint}</p>}
        <p className="mt-5 text-[13px] font-bold uppercase tracking-[0.14em] text-[#9a6b00]">{t.alive}: {aliveList.length}</p>
        {playersRow}
        {rolesPanel}
      </div>
    );
  }

  /* ---------- экран игрока ---------- */
  if (!mine) return null;

  if (v.phase === "over") {
   
    return (
      <div className="py-4 text-center">
        <h2 className="text-3xl font-extrabold text-[#1b2431]">{v.winner === "traitors" ? t.winT : t.winD}</h2>
        <p className="mt-1 text-[15px] font-semibold text-[#5b5a50]">{roleName(lang, role)}</p>
        <div className="mt-5"><Announce v={v} lang={lang} /></div>
        <h3 className="mt-6 text-left text-[13px] font-bold uppercase tracking-[0.14em] text-[#9a6b00]">{t.roles}</h3>
        <div className="mt-2 space-y-1.5">
          {v.players.map((p) => (
            <div key={p.id} className="flex items-center gap-3 rounded-2xl bg-white px-3 py-2 text-left ring-1 ring-[#ece6d3]">
              <GameAvatar avatar={p.avatar} size={30} dim={!p.alive} />
              <span className="min-w-0 flex-1 truncate font-bold text-[#1b2431]">{p.nickname}</span>
              <span className={"text-[13px] font-bold " + (p.role === "traitor" ? "text-[#b94a3e]" : "text-[#2f7d5b]")}>{roleName(lang, p.role)}</span>
            </div>
          ))}
        </div>
      </div>
    );
  }

  const roleCard = roleInfo && (
    <div className="rounded-3xl bg-[#1b2431] p-5 text-white">
      <p className="text-[12px] font-bold uppercase tracking-[0.16em] text-[#ffc93c]">{t.yourRole}</p>
      <p className="mt-1 text-3xl font-extrabold">{roleInfo.name}</p>
      <p className="mt-2 text-[15px] leading-relaxed text-white/80">{roleInfo.text}</p>
      {mine.mates.length > 0 && <p className="mt-3 text-[14px] font-semibold text-[#ffc93c]">{t.teammates}: {mine.mates.join(", ")}</p>}
    </div>
  );

  if (v.phase === "roles") {
    return (
      <div className="py-2">
        {roleCard}
        <p className="mt-3 text-center text-[13px] font-semibold text-[#7a7466]">{t.secret}</p>
        <p className="mt-1 text-center"><Timer v={v} now={now} /></p>
      </div>
    );
  }

  if (!mine.alive) {
    return (
      <div className="space-y-4 py-2">
        <p className="rounded-2xl bg-white p-4 text-center text-[15px] font-semibold text-[#5b5a50] ring-1 ring-[#ece6d3]">{t.dead}</p>
        <Announce v={v} lang={lang} />
        <p className="text-center"><Timer v={v} now={now} /></p>
      </div>
    );
  }

  if (v.phase === "night") {
    const prompt = role === "traitor" ? t.pickKill : role === "healer" ? t.pickSave : role === "prophet" ? t.pickCheck : t.pickPray;
    return (
      <div className="space-y-4 py-2">
        <div className="flex items-center justify-between">
          <span className="flex items-center gap-2 text-lg font-extrabold text-[#1b2431]"><Moon size={20} />{t.night}</span>
          <Timer v={v} now={now} />
        </div>
        {v.announce && <Announce v={v} lang={lang} />}
        {mine.nightDone ? (
          <div className="rounded-3xl bg-white p-6 text-center ring-1 ring-[#ece6d3]">
            <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[#ffc93c]"><Check size={24} /></span>
            <p className="mt-3 text-lg font-extrabold text-[#1b2431]">{t.done}</p>
            <p className="text-[14px] text-[#7a7466]">{t.waitNight}</p>
          </div>
        ) : (
          <Picker v={v} lang={lang} prompt={prompt} allowSelf={role === "healer" && !!mine.canSelfHeal} hint={role === "healer" && !mine.canSelfHeal ? "" : role === "healer" ? t.healLeft : ""} onPick={(id) => onNight?.(id)} label={t.confirm} />
        )}
        <details className="rounded-2xl bg-white px-4 py-3 text-[14px] ring-1 ring-[#ece6d3]">
          <summary className="cursor-pointer font-bold text-[#1b2431]">{t.yourRole}: {roleInfo?.name}</summary>
          <p className="mt-2 text-[#5b5a50]">{roleInfo?.text}</p>
          {mine.mates.length > 0 && <p className="mt-2 font-semibold text-[#9a6b00]">{t.teammates}: {mine.mates.join(", ")}</p>}
        </details>
      </div>
    );
  }

  if (v.phase === "day") {
    return (
      <div className="space-y-4 py-2">
        <div className="flex items-center justify-between">
          <span className="flex items-center gap-2 text-lg font-extrabold text-[#1b2431]"><Sun size={20} />{t.day}</span>
          <Timer v={v} now={now} />
        </div>
        <Announce v={v} lang={lang} />
        {mine.check && mine.check.round === v.round && (
          <p className="rounded-2xl bg-[#fff4d1] p-4 text-[15px] font-semibold text-[#7a5600]">{t.checkResult(mine.check.nickname, mine.check.traitor)}</p>
        )}
        <p className="text-[15px] text-[#5b5a50]">{t.discuss}</p>
        {roleCard}
      </div>
    );
  }

  /* vote */
  return (
    <div className="space-y-4 py-2">
      <div className="flex items-center justify-between">
        <span className="flex items-center gap-2 text-lg font-extrabold text-[#1b2431]"><Swords size={20} />{t.vote}</span>
        <Timer v={v} now={now} />
      </div>
      {mine.voted ? (
        <div className="rounded-3xl bg-white p-6 text-center ring-1 ring-[#ece6d3]">
          <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[#ffc93c]"><Check size={24} /></span>
          <p className="mt-3 text-lg font-extrabold text-[#1b2431]">{t.done}</p>
          <p className="text-[14px] text-[#7a7466]">{t.waitNight}</p>
        </div>
      ) : (
        <Picker v={v} lang={lang} prompt={t.voteSub} allowSelf={false} onPick={(id) => onVote?.(id)} label={t.confirm} onSkip={() => onVote?.(0)} skipLabel={t.skipVote} />
      )}
    </div>
  );
}