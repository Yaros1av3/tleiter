"use client";

import { useEffect, useState } from "react";
import { Volume2, VolumeX } from "lucide-react";

import { sound } from "@/lib/gameSound";

/* Кнопка звука: одно касание включает музыку/эффекты (браузеры требуют касания) */
export default function SoundToggle({ lang, compact = false }: { lang: "ru" | "de"; compact?: boolean }) {
  const [st, setSt] = useState({ enabled: false, running: false });

  useEffect(() => {
    const read = () => setSt(sound.state());
    read();
    return sound.subscribe(read);
  }, []);

  const on = st.enabled && st.running;
  const needsTap = st.enabled && !st.running;
  const label = on
    ? lang === "ru" ? "Звук включён" : "Ton an"
    : needsTap
      ? lang === "ru" ? "Нажми, чтобы включить звук" : "Tippen für Ton"
      : lang === "ru" ? "Включить звук" : "Ton einschalten";

  return (
    <button
      type="button"
      onClick={() => void sound.toggle()}
      aria-label={label}
      style={{ touchAction: "manipulation" }}
      className={
        "flex h-10 items-center gap-1.5 rounded-full px-3 text-[13px] font-bold transition-colors duration-500 " +
        (on ? "bg-[#ffc93c] text-[#1b2431]" : needsTap ? "animate-pulse bg-red-500 text-white" : "bg-white text-[#6f6a5c] ring-1 ring-[#e2dcc8]")
      }
    >
      {on ? <Volume2 size={16} /> : <VolumeX size={16} />}
      {!compact && label}
    </button>
  );
}