"use client";

import { useEffect, useState } from "react";
import { Anchor, Bird, Compass, Crown, Flame, Gem, Heart, Moon, Mountain, Shield, Ship, Sprout, Star, Sun, Trophy, Zap } from "lucide-react";
import type { LucideIcon } from "lucide-react";

import { CharacterArt } from "@/components/games/Characters";
import { AVATAR_COLORS, TEAMS, type Lang } from "@/lib/gamesClient";

const ICONS: Record<string, LucideIcon> = {
  anchor: Anchor, bird: Bird, ship: Ship, mountain: Mountain, sun: Sun, moon: Moon, crown: Crown, flame: Flame,
  star: Star, shield: Shield, sprout: Sprout, heart: Heart, zap: Zap, trophy: Trophy, gem: Gem, compass: Compass,
};

export function GameAvatar({ avatar, size = 40, dim = false }: { avatar: string | null; size?: number; dim?: boolean }) {
  const [icon, ci] = (avatar ?? "star:0").split(":");
  const c = AVATAR_COLORS[Number(ci)] ?? AVATAR_COLORS[0];
  const Icon = ICONS[icon];
  return (
    <span
      className="inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full transition-opacity duration-700"
      style={{ width: size, height: size, background: c.bg, color: c.fg, opacity: dim ? 0.35 : 1 }}
    >
      {Icon ? <Icon size={Math.round(size * 0.5)} strokeWidth={2.2} /> : <CharacterArt id={icon} />}
    </span>
  );
}

export function PlayerChip({ nickname, avatar, size = 36, dim = false, team, lang = "ru" }: { nickname: string; avatar: string | null; size?: number; dim?: boolean; team?: number | null; lang?: Lang }) {
  return (
    <span className="inline-flex max-w-full items-center gap-2 rounded-full bg-white py-1 pl-1 pr-3.5 ring-1 ring-[#ece6d3] transition-opacity duration-700" style={{ opacity: dim ? 0.45 : 1 }}>
      <GameAvatar avatar={avatar} size={size} />
      <span className="truncate text-[15px] font-bold text-[#1b2431]">{nickname}</span>
      {team !== null && team !== undefined && TEAMS[team] && (
        <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: TEAMS[team].color }} title={lang === "ru" ? TEAMS[team].ru : TEAMS[team].de} />
      )}
    </span>
  );
}

export function TeamBadge({ team, lang }: { team: number | null; lang: Lang }) {
  if (team === null || !TEAMS[team]) return null;
  const t = TEAMS[team];
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[13px] font-bold text-white" style={{ background: t.color }}>
      {lang === "ru" ? t.ru : t.de}
    </span>
  );
}

/* Подиум: столбики медленно вырастают */
export function Podium({ top, lang, unit = "" }: { top: { nickname: string; avatar: string | null; score: number }[]; lang: Lang; unit?: string }) {
  const [up, setUp] = useState(false);
  useEffect(() => {
    const id = setTimeout(() => setUp(true), 150);
    return () => clearTimeout(id);
  }, []);
  const order = [1, 0, 2]; // 2 место слева, 1 в центре, 3 справа
  const heights = [100, 150, 70];
  const medal = ["#FFC93C", "#D8D5C8", "#E0A15B"];
  return (
    <div className="mx-auto flex max-w-xl items-end justify-center gap-3">
      {order.map((i) => {
        const p = top[i];
        if (!p) return <div key={i} className="flex-1" />;
        return (
          <div key={i} className="flex flex-1 flex-col items-center">
            <GameAvatar avatar={p.avatar} size={i === 0 ? 64 : 52} />
            <p className="mt-2 max-w-full truncate text-center text-[15px] font-extrabold text-[#1b2431]">{p.nickname}</p>
            <p className="text-[13px] font-semibold text-[#7a7466]">{p.score}{unit}</p>
            <div
              className="mt-2 flex w-full items-start justify-center rounded-t-2xl pt-2 text-[28px] font-extrabold text-[#1b2431]"
              style={{ background: medal[i], height: up ? heights[i] : 0, transition: "height 1400ms cubic-bezier(0.22,1,0.36,1)", overflow: "hidden" }}
            >
              {i + 1}
            </div>
          </div>
        );
      })}
      <span className="sr-only">{lang}</span>
    </div>
  );
}

export function Shell({ children, wide = false }: { children: React.ReactNode; wide?: boolean }) {
  return <div className={"mx-auto w-full px-4 " + (wide ? "max-w-5xl" : "max-w-md")}>{children}</div>;
}