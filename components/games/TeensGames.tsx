"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { ChevronRight, Gamepad2, Loader2, Moon, Paintbrush, Swords } from "lucide-react";

type Room = { code: string; type: "quiz" | "mafia" | "draw"; status: string; mode: string; host: string | null; joined: boolean };
type State = { enabled: boolean; rooms: Room[] } | null;

const TX = {
  ru: {
    title: "Игры",
    empty: "Сейчас нет открытых игр",
    emptyText: "Когда служитель откроет игру, она появится здесь. Эта страница обновляется сама.",
    off: "Игры сейчас отдыхают",
    offText: "Служители откроют их, когда будет время поиграть.",
    quiz: "Квиз",
    mafia: "Мафия",
    draw: "Рисуй и угадывай",
    team: "командами",
    solo: "каждый сам за себя",
    join: "Войти",
    back: "Вернуться в игру",
    running: "Идёт игра",
    waiting: "Идёт набор игроков",
    by: "Ведёт",
    open: "Открытые игры",
  },
  de: {
    title: "Spiele",
    empty: "Gerade ist kein Spiel offen",
    emptyText: "Sobald die Leitung ein Spiel öffnet, erscheint es hier. Die Seite aktualisiert sich selbst.",
    off: "Die Spiele machen gerade Pause",
    offText: "Die Leitung öffnet sie, wenn Zeit zum Spielen ist.",
    quiz: "Quiz",
    mafia: "Mafia",
    draw: "Malen und Raten",
    team: "in Teams",
    solo: "jeder für sich",
    join: "Beitreten",
    back: "Zurück ins Spiel",
    running: "Läuft gerade",
    waiting: "Spieler werden gesucht",
    by: "Leitung",
    open: "Offene Spiele",
  },
};

export default function TeensGames({ lang }: { lang: "ru" | "de" }) {
  const t = TX[lang];
  const router = useRouter();
  const [state, setState] = useState<State>(null);

  useEffect(() => {
    let alive = true;
    const load = async () => {
      if (document.visibilityState !== "visible") return;
      try {
        const r = await fetch("/api/games/play", { cache: "no-store" });
        if (!r.ok) return;
        const d = (await r.json()) as { enabled: boolean; rooms: Room[] };
        if (alive) setState(d);
      } catch {
        /* следующий опрос */
      }
    };
    void load();
    const id = setInterval(load, 4000);
    return () => {
      alive = false;
      clearInterval(id);
    };
  }, []);

  if (!state) return <div className="flex justify-center py-20"><Loader2 className="animate-spin text-[#1b2431]" /></div>;

  if (!state.enabled || state.rooms.length === 0) {
    return (
      <div className="flex flex-col items-center px-6 py-16 text-center">
        <div className="mb-4 flex h-20 w-20 items-center justify-center rounded-3xl bg-[#ffc93c] text-[#1b2431]">
          <Gamepad2 className="h-9 w-9" strokeWidth={2} />
        </div>
        <h2 className="text-xl font-extrabold text-[#1b2431]">{state.enabled ? t.empty : t.off}</h2>
        <p className="mt-2 max-w-xs text-sm text-[#7a7466]">{state.enabled ? t.emptyText : t.offText}</p>
      </div>
    );
  }

  return (
    <div className="mt-5">
      <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#9a6b00]">{t.open}</p>
      <div className="mt-3 space-y-3">
        {state.rooms.map((r) => {
          const Icon = r.type === "mafia" ? Moon : r.type === "draw" ? Paintbrush : Swords;
          return (
            <button
              key={r.code}
              type="button"
              onClick={() => router.push(`/t/play/${r.code}`)}
              className="flex w-full items-center gap-4 rounded-[22px] border border-[#ece6d3] bg-white p-4 text-left"
            >
              <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-[#1b2431] text-[#ffc93c]">
                <Icon size={26} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-[18px] font-extrabold text-[#1b2431]">{r.type === "mafia" ? t.mafia : r.type === "draw" ? t.draw : t.quiz}</span>
                <span className="block truncate text-[13px] text-[#7a7466]">
                  {r.type === "quiz" ? (r.mode === "team" ? t.team : t.solo) + " · " : ""}
                  {r.status === "lobby" ? t.waiting : t.running}
                  {r.host ? ` · ${t.by}: ${r.host}` : ""}
                </span>
              </span>
              <span className="flex items-center gap-1 rounded-full bg-[#ffc93c] px-4 py-2 text-[14px] font-bold text-[#1b2431]">
                {r.joined ? t.back : t.join}
                <ChevronRight size={16} />
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}