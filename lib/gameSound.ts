"use client";

import { useEffect, useState } from "react";

/*
 * Звук для игр без файлов: музыка и эффекты синтезируются в браузере (Web Audio).
 * Музыка играет у ведущего (на экране/колонке), на телефонах игроков только короткие эффекты.
 */

type Ctx = AudioContext;

let ctx: Ctx | null = null;
let master: GainNode | null = null;
let enabled = false;
let loaded = false;
const listeners = new Set<() => void>();

function emit() {
  listeners.forEach((l) => l());
}

function load() {
  if (loaded || typeof window === "undefined") return;
  loaded = true;
  try {
    enabled = localStorage.getItem("game-sound") !== "off"; // по умолчанию звук включён
  } catch {
    enabled = true;
  }
  // первое касание в любом месте страницы разрешает звук в браузере
  const first = () => {
    window.removeEventListener("pointerdown", first, true);
    void sound.unlock();
  };
  window.addEventListener("pointerdown", first, true);
}

function getCtx(): Ctx | null {
  if (typeof window === "undefined") return null;
  if (!ctx) {
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = 0.5;
    master.connect(ctx.destination);
  }
  return ctx;
}

export const sound = {
  subscribe(l: () => void) {
    listeners.add(l);
    return () => {
      listeners.delete(l);
    };
  },
  /** включён ли звук и разрешил ли его браузер */
  state() {
    load();
    return { enabled, running: ctx?.state === "running" };
  },
  /** вызывать из нажатия кнопки: браузеры разрешают звук только после касания */
  async unlock() {
    load();
    const c = getCtx();
    if (c && c.state !== "running") {
      try {
        await c.resume();
      } catch {
        /* ignore */
      }
    }
    emit();
  },
  async toggle() {
    load();
    const c = getCtx();
    const needsResume = enabled && c && c.state !== "running";
    if (needsResume) {
      await sound.unlock();
      return;
    }
    enabled = !enabled;
    try {
      localStorage.setItem("game-sound", enabled ? "on" : "off");
    } catch {
      /* ignore */
    }
    if (enabled) await sound.unlock();
    else music.stop();
    emit();
  },
  ready() {
    load();
    return enabled && ctx?.state === "running";
  },
};

/* ---------- ноты ---------- */
const hz = (semi: number) => 440 * Math.pow(2, (semi - 9) / 12); // 0 = до средней октавы

function tone(c: Ctx, t: number, f: number, dur: number, type: OscillatorType, vol: number, dest: AudioNode, lp?: number) {
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = type;
  o.frequency.setValueAtTime(f, t);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, t + Math.max(0.04, dur));
  let node: AudioNode = o;
  if (lp) {
    const flt = c.createBiquadFilter();
    flt.type = "lowpass";
    flt.frequency.value = lp;
    o.connect(flt);
    node = flt;
  }
  node.connect(g);
  g.connect(dest);
  o.start(t);
  o.stop(t + dur + 0.05);
}

function noiseHit(c: Ctx, t: number, vol: number, dest: AudioNode) {
  const len = Math.floor(c.sampleRate * 0.04);
  const buf = c.createBuffer(1, len, c.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const s = c.createBufferSource();
  s.buffer = buf;
  const hp = c.createBiquadFilter();
  hp.type = "highpass";
  hp.frequency.value = 6000;
  const g = c.createGain();
  g.gain.value = vol;
  s.connect(hp);
  hp.connect(g);
  g.connect(dest);
  s.start(t);
}

/* ---------- музыка ---------- */
type Kind = "lobby" | "question" | "draw";

// мажорная пентатоника: до, ре, ми, соль, ля (в полутонах)
const PENT = [0, 2, 4, 7, 9];

let timer: ReturnType<typeof setInterval> | null = null;
let current: Kind | null = null;

export const music = {
  /** progress() = 0..1, как далеко ушло время вопроса: чем больше, тем быстрее музыка */
  play(kind: Kind, progress: () => number = () => 0) {
    if (!sound.ready() || !master) return;
    if (current === kind && timer) return;
    music.stop();
    const c = ctx!;
    current = kind;
    let step = 0;
    let next = c.currentTime + 0.08;

    const tempo = () => {
      if (kind === "lobby") return 104;
      const p = Math.min(1, Math.max(0, progress()));
      return (kind === "question" ? 112 : 96) + 88 * Math.pow(p, 1.4); // ускоряется к концу
    };

    const schedule = () => {
      const m = master!;
      while (next < c.currentTime + 0.35) {
        const bpm = tempo();
        const eighth = 60 / bpm / 2;
        const bar = Math.floor(step / 8) % 4;
        const i = step % 8;

        if (kind === "lobby") {
          const root = [0, 5, 7, 5][bar];
          // бас на сильные доли
          if (i % 4 === 0) tone(c, next, hz(root - 12), eighth * 3.2, "triangle", 0.22, m, 600);
          // весёлая мелодия-арпеджио
          const idx = [0, 2, 1, 3, 2, 4, 3, 1][i];
          tone(c, next, hz(root + 12 + PENT[idx]), eighth * 0.9, "triangle", 0.16, m);
          if (i % 2 === 1) noiseHit(c, next, 0.03, m);
        } else if (kind === "question") {
          // напряжённый бас + тикающий хэт, темп растёт
          const line = [0, 0, 7, 0, 5, 0, 7, 3][(i + bar * 2) % 8];
          tone(c, next, hz(line - 24 + (bar === 3 ? 2 : 0)), eighth * 0.85, "sawtooth", 0.16, m, 520);
          noiseHit(c, next, 0.05, m);
          if (i % 2 === 0) tone(c, next, hz(12 + PENT[(i / 2 + bar) % 5]), eighth * 0.5, "square", 0.045, m, 2400);
          if (i === 0 || i === 4) tone(c, next, 90, 0.09, "sine", 0.3, m); // «бочка»
        } else {
          // рисование: лёгкая спокойная петля
          const idx = [0, 1, 2, 1, 3, 2, 1, 0][(i + bar) % 8];
          tone(c, next, hz(PENT[idx]), eighth * 1.4, "sine", 0.12, m);
          if (i % 4 === 0) tone(c, next, hz(-12 + (bar % 2) * 5), eighth * 3, "triangle", 0.14, m, 500);
        }

        next += eighth;
        step += 1;
      }
    };

    schedule();
    timer = setInterval(schedule, 90);
  },
  stop() {
    if (timer) clearInterval(timer);
    timer = null;
    current = null;
  },
};

/* ---------- эффекты ---------- */
function sfx(fn: (c: Ctx, t: number, m: GainNode) => void) {
  if (!sound.ready() || !ctx || !master) return;
  fn(ctx, ctx.currentTime + 0.01, master);
}

export const sfxs = {
  tap: () => sfx((c, t, m) => tone(c, t, 660, 0.07, "triangle", 0.2, m)),
  beep: (high = false) => sfx((c, t, m) => tone(c, t, high ? 1046 : 660, 0.16, "square", 0.12, m, 3000)),
  correct: () =>
    sfx((c, t, m) => {
      [523, 659, 784, 1046].forEach((f, i) => tone(c, t + i * 0.08, f, 0.22, "triangle", 0.22, m));
    }),
  wrong: () =>
    sfx((c, t, m) => {
      tone(c, t, 220, 0.2, "sawtooth", 0.16, m, 900);
      tone(c, t + 0.14, 165, 0.32, "sawtooth", 0.16, m, 700);
    }),
  reveal: () =>
    sfx((c, t, m) => {
      [392, 494, 587].forEach((f, i) => tone(c, t + i * 0.1, f, 0.3, "triangle", 0.2, m));
    }),
  fanfare: () =>
    sfx((c, t, m) => {
      const notes: [number, number][] = [[523, 0], [523, 0.14], [523, 0.28], [698, 0.42], [587, 0.7], [698, 0.84], [880, 1.1]];
      notes.forEach(([f, d]) => {
        tone(c, t + d, f, 0.32, "triangle", 0.24, m);
        tone(c, t + d, f / 2, 0.32, "sawtooth", 0.06, m, 800);
      });
    }),
  guess: () => sfx((c, t, m) => { tone(c, t, 784, 0.12, "triangle", 0.2, m); tone(c, t + 0.1, 1175, 0.2, "triangle", 0.2, m); }),
};

/* перерисовать компонент, когда звук включили или разрешили */
export function useSoundVersion() {
  const [v, setV] = useState(0);
  useEffect(() => sound.subscribe(() => setV((n) => n + 1)), []);
  return v;
}