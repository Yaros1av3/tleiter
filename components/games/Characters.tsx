"use client";

import type { ReactNode } from "react";

/* Герои Библии для игр: нарисованы кодом (SVG), мягко двигаются.
   По рисовке можно догадаться, кто это: нимб, крылья, борода и посох, арфа, кит и т.д. */

if (typeof document !== "undefined" && !document.getElementById("gc-style")) {
  const st = document.createElement("style");
  st.id = "gc-style";
  st.textContent = `
@keyframes gc-bob{0%,100%{transform:translateY(0)}50%{transform:translateY(-2.4px)}}
@keyframes gc-blink{0%,90%,100%{transform:scaleY(1)}94%{transform:scaleY(.1)}}
@keyframes gc-glow{0%,100%{opacity:.7}50%{opacity:1}}
@keyframes gc-sway{0%,100%{transform:rotate(-4deg)}50%{transform:rotate(4deg)}}
@keyframes gc-flapL{0%,100%{transform:rotate(0deg)}50%{transform:rotate(-9deg)}}
@keyframes gc-flapR{0%,100%{transform:rotate(0deg)}50%{transform:rotate(9deg)}}
@keyframes gc-wave{0%,100%{transform:translateY(0)}50%{transform:translateY(2.5px)}}
@keyframes gc-hop{0%,100%{transform:translateY(0)}50%{transform:translateY(-3.5px)}}
.gc-bob{animation:gc-bob 3.4s ease-in-out infinite}
.gc-blink{transform-box:fill-box;transform-origin:center;animation:gc-blink 5s infinite}
.gc-glow{animation:gc-glow 3s ease-in-out infinite}
.gc-sway{animation:gc-sway 4s ease-in-out infinite}
.gc-flapL{animation:gc-flapL 2.8s ease-in-out infinite}
.gc-flapR{animation:gc-flapR 2.8s ease-in-out infinite}
.gc-wave{animation:gc-wave 3s ease-in-out infinite}
.gc-hop{animation:gc-hop 2.6s ease-in-out infinite;animation-delay:.6s}
@media (prefers-reduced-motion:reduce){.gc-bob,.gc-blink,.gc-glow,.gc-sway,.gc-flapL,.gc-flapR,.gc-wave,.gc-hop{animation:none}}
`;
  document.head.appendChild(st);
}

const SKIN = "#F0C49A";
const SKIN2 = "#D9A273";
const INK = "#1B2431";

function Face({ cx = 50, cy = 44, skin = SKIN }: { cx?: number; cy?: number; skin?: string }) {
  return (
    <>
      <circle cx={cx} cy={cy} r="16" fill={skin} />
      <g className="gc-blink">
        <circle cx={cx - 6.5} cy={cy} r="2.1" fill={INK} />
        <circle cx={cx + 6.5} cy={cy} r="2.1" fill={INK} />
      </g>
      <circle cx={cx - 10} cy={cy + 5} r="2.6" fill="#E8836B" opacity=".35" />
      <circle cx={cx + 10} cy={cy + 5} r="2.6" fill="#E8836B" opacity=".35" />
      <path d={`M${cx - 5} ${cy + 8} Q${cx} ${cy + 12} ${cx + 5} ${cy + 8}`} stroke="#7A3E2B" strokeWidth="1.8" fill="none" strokeLinecap="round" />
    </>
  );
}

const Halo = ({ y = 21 }: { y?: number }) => (
  <g className="gc-glow">
    <ellipse cx="50" cy={y} rx="18" ry="5" fill="none" stroke="#C98F00" strokeWidth="5.4" />
    <ellipse cx="50" cy={y} rx="18" ry="5" fill="none" stroke="#FFE27A" strokeWidth="3" />
  </g>
);
const Neck = ({ skin = SKIN }: { skin?: string }) => <rect x="45" y="56" width="10" height="12" rx="4" fill={skin} />;

function Jesus() {
  return (
    <g className="gc-bob">
      <path d="M32 44 Q30 24 50 24 Q70 24 68 44 Q69 64 62 72 L38 72 Q31 64 32 44Z" fill="#6B4423" />
      <path d="M16 100 Q18 68 50 64 Q82 68 84 100Z" fill="#FFFFFF" />
      <path d="M50 66 L50 100" stroke="#E5E1D5" strokeWidth="1.6" />
      <path d="M22 100 Q26 76 46 68 Q36 84 38 100Z" fill="#B94A3E" opacity=".92" />
      <Neck />
      <Face />
      <path d="M36 55 Q39 74 50 75 Q61 74 64 55 Q58 63 50 63 Q42 63 36 55Z" fill="#6B4423" />
      <path d="M34 42 Q36 27 50 27 Q64 27 66 42 Q58 34 50 35 Q42 34 34 42Z" fill="#6B4423" />
      <Halo y={19} />
    </g>
  );
}

function Mary() {
  return (
    <g className="gc-bob">
      <path d="M28 46 Q26 20 50 20 Q74 20 72 46 Q74 70 62 78 L38 78 Q26 70 28 46Z" fill="#3B6EA5" />
      <path d="M14 100 Q18 70 50 66 Q82 70 86 100Z" fill="#3B6EA5" />
      <path d="M36 64 Q50 74 64 64 L66 72 Q50 82 34 72Z" fill="#FFFFFF" />
      <Neck />
      <Face />
      <path d="M33 44 Q34 27 50 27 Q66 27 67 44 Q60 35 50 35 Q40 35 33 44Z" fill="#3B6EA5" />
      <Halo y={17} />
    </g>
  );
}

function Angel() {
  return (
    <g>
      <g className="gc-flapL" style={{ transformOrigin: "38px 68px" }}>
        <ellipse cx="20" cy="62" rx="14" ry="27" transform="rotate(28 20 62)" fill="#FFFFFF" stroke="#E5E1D5" strokeWidth="1.5" />
        <ellipse cx="26" cy="58" rx="8" ry="18" transform="rotate(28 26 58)" fill="#F3F0E6" />
      </g>
      <g className="gc-flapR" style={{ transformOrigin: "62px 68px" }}>
        <ellipse cx="80" cy="62" rx="14" ry="27" transform="rotate(-28 80 62)" fill="#FFFFFF" stroke="#E5E1D5" strokeWidth="1.5" />
        <ellipse cx="74" cy="58" rx="8" ry="18" transform="rotate(-28 74 58)" fill="#F3F0E6" />
      </g>
      <g className="gc-bob">
        <path d="M22 100 Q24 68 50 64 Q76 68 78 100Z" fill="#FFFFFF" stroke="#E5E1D5" strokeWidth="1.2" />
        <path d="M44 70 L50 78 L56 70" stroke="#FFC93C" strokeWidth="3" fill="none" strokeLinecap="round" />
        <Neck />
        <Face />
        <path d="M34 42 Q36 25 50 25 Q64 25 66 42 Q58 33 50 35 Q42 33 34 42Z" fill="#F4C242" />
        <Halo y={17} />
      </g>
    </g>
  );
}

function Moses() {
  return (
    <g>
      <g className="gc-bob">
        <path d="M31 44 Q30 22 50 22 Q70 22 69 44 Q71 72 60 80 L40 80 Q29 72 31 44Z" fill="#EDEDED" />
        <path d="M16 100 Q18 68 50 64 Q82 68 84 100Z" fill="#8A5A2B" />
        <path d="M30 100 Q34 78 50 72 Q66 78 70 100" stroke="#3B6EA5" strokeWidth="5" fill="none" opacity=".9" />
        <Neck />
        <Face />
        <path d="M35 53 Q36 84 50 88 Q64 84 65 53 Q58 63 50 63 Q42 63 35 53Z" fill="#F7F7F7" stroke="#D5D5D5" strokeWidth="1" />
        <path d="M34 42 Q36 27 50 27 Q64 27 66 42 Q58 34 50 35 Q42 34 34 42Z" fill="#EDEDED" />
        <rect x="38" y="80" width="10" height="14" rx="3.5" fill="#E3E0D6" stroke="#A8A593" strokeWidth="1" />
        <rect x="52" y="80" width="10" height="14" rx="3.5" fill="#E3E0D6" stroke="#A8A593" strokeWidth="1" />
        <path d="M41 85 H45 M41 89 H45 M55 85 H59 M55 89 H59" stroke="#A8A593" strokeWidth="1.2" />
      </g>
      <g className="gc-sway" style={{ transformOrigin: "84px 100px" }}>
        <path d="M84 100 L84 50" stroke="#6B4423" strokeWidth="4" strokeLinecap="round" />
        <path d="M84 50 Q84 40 76 43" stroke="#6B4423" strokeWidth="4" fill="none" strokeLinecap="round" />
      </g>
    </g>
  );
}

function Noah() {
  return (
    <g>
      <g className="gc-bob">
        <path d="M16 100 Q18 68 50 64 Q82 68 84 100Z" fill="#4F7F73" />
        <Neck />
        <Face />
        <path d="M35 53 Q36 82 50 86 Q64 82 65 53 Q58 63 50 63 Q42 63 35 53Z" fill="#C9C9C9" stroke="#AAAAAA" strokeWidth="1" />
        <path d="M34 36 Q36 20 50 20 Q64 20 66 36Z" fill="#7A5230" />
        <rect x="29" y="34" width="42" height="6" rx="3" fill="#5E3E22" />
      </g>
      <g className="gc-hop">
        <ellipse cx="76" cy="70" rx="8" ry="5.5" fill="#FFFFFF" stroke="#E5E1D5" strokeWidth="1" />
        <circle cx="82" cy="66" r="4" fill="#FFFFFF" stroke="#E5E1D5" strokeWidth="1" />
        <path d="M85.5 66 L89 67.5 L85.5 68.5Z" fill="#FF9D3C" />
        <circle cx="83" cy="65.5" r="0.9" fill={INK} />
        <path d="M70 70 Q64 66 62 72 Q68 74 72 72Z" fill="#E5E1D5" />
        <path d="M80 74 Q86 80 92 76" stroke="#5E8C4A" strokeWidth="1.6" fill="none" strokeLinecap="round" />
        <ellipse cx="88" cy="79" rx="2.6" ry="1.4" fill="#5E8C4A" transform="rotate(-20 88 79)" />
      </g>
    </g>
  );
}

function David() {
  return (
    <g>
      <g className="gc-bob">
        <path d="M18 100 Q20 68 50 64 Q80 68 82 100Z" fill="#C2553A" />
        <path d="M34 100 L34 78 M66 100 L66 78" stroke="#A8402A" strokeWidth="2" />
        <Neck />
        <Face />
        <path d="M34 43 Q33 25 50 25 Q67 25 66 43 Q60 33 50 35 Q40 33 34 43Z" fill="#B5541C" />
        <path d="M39 27 L42 19 L46 25 L50 17 L54 25 L58 19 L61 27Z" fill="#FFC93C" stroke="#E0A800" strokeWidth="1" strokeLinejoin="round" />
        <circle cx="50" cy="22" r="1.6" fill="#D94B4B" />
      </g>
      <g className="gc-sway" style={{ transformOrigin: "20px 98px" }}>
        <path d="M14 98 L14 62 Q14 52 28 56 L40 74" stroke="#E0A800" strokeWidth="4" fill="none" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M20 62 L20 94 M26 60 L26 88 M32 66 L32 82" stroke="#FFE08A" strokeWidth="1.5" strokeLinecap="round" />
      </g>
    </g>
  );
}

function Daniel() {
  return (
    <g transform="translate(-9 0)">
      <g className="gc-bob">
        <path d="M18 100 Q20 68 50 64 Q80 68 82 100Z" fill="#6B5AA6" />
        <Neck skin={SKIN2} />
        <Face skin={SKIN2} />
        <path d="M34 44 Q32 24 50 24 Q68 24 66 44 Q62 32 50 34 Q38 32 34 44Z" fill="#3A2A1E" />
      </g>
      <g className="gc-hop">
        <circle cx="82" cy="80" r="15" fill="#E0902B" />
        <circle cx="82" cy="81" r="10" fill="#F2C14E" />
        <circle cx="74" cy="70" r="4" fill="#E0902B" />
        <circle cx="90" cy="70" r="4" fill="#E0902B" />
        <circle cx="78.5" cy="79" r="1.5" fill={INK} />
        <circle cx="85.5" cy="79" r="1.5" fill={INK} />
        <path d="M80 83 L84 83 L82 86Z" fill="#7A3E2B" />
        <path d="M78 88 Q82 91 86 88" stroke="#7A3E2B" strokeWidth="1.4" fill="none" strokeLinecap="round" />
      </g>
    </g>
  );
}

function Jonah() {
  return (
    <g>
      <g className="gc-wave">
        <path d="M6 70 Q8 48 42 50 Q74 52 88 68 Q92 60 98 58 Q98 68 92 74 Q98 82 99 92 Q90 90 86 84 Q70 98 40 96 Q8 94 6 70Z" fill="#4A8FC9" />
        <ellipse cx="46" cy="86" rx="30" ry="9" fill="#CFE6F5" opacity=".9" />
        <path d="M6 72 Q22 78 38 72 Q22 66 6 72Z" fill="#8E2B2B" />
        <circle cx="20" cy="62" r="9" fill={SKIN2} />
        <path d="M11 60 Q12 50 20 51 Q28 50 29 60 Q24 54 20 56 Q15 54 11 60Z" fill="#3A2A1E" />
        <circle cx="17" cy="62" r="1.3" fill={INK} />
        <circle cx="23" cy="62" r="1.3" fill={INK} />
        <path d="M17.5 66 Q20 68.5 22.5 66" stroke="#7A3E2B" strokeWidth="1.2" fill="none" strokeLinecap="round" />
        <path d="M8 70 Q22 82 38 70 L38 74 Q22 86 8 74Z" fill="#4A8FC9" />
        <circle cx="58" cy="66" r="3" fill="#FFFFFF" />
        <circle cx="58.8" cy="66.4" r="1.5" fill={INK} />
        <path d="M70 52 Q72 40 66 34 M70 52 Q78 40 84 36" stroke="#9FD0EE" strokeWidth="3" fill="none" strokeLinecap="round" className="gc-glow" />
      </g>
    </g>
  );
}

function Samson() {
  return (
    <g>
      <g className="gc-bob">
        <g className="gc-sway" style={{ transformOrigin: "50px 24px" }}>
          <path d="M28 40 Q26 20 50 20 Q74 20 72 40 Q77 64 70 88 L60 88 Q67 62 62 46 L38 46 Q33 62 40 88 L30 88 Q23 64 28 40Z" fill="#3A2A1E" />
        </g>
        <path d="M30 76 Q12 74 12 52" stroke={SKIN} strokeWidth="10" fill="none" strokeLinecap="round" />
        <path d="M70 76 Q88 74 88 52" stroke={SKIN} strokeWidth="10" fill="none" strokeLinecap="round" />
        <circle cx="19" cy="66" r="7" fill={SKIN} />
        <circle cx="81" cy="66" r="7" fill={SKIN} />
        <circle cx="12" cy="49" r="6.5" fill={SKIN} />
        <circle cx="88" cy="49" r="6.5" fill={SKIN} />
        <path d="M26 100 Q28 68 50 64 Q72 68 74 100Z" fill="#B8742F" />
        <Neck />
        <Face />
        <path d="M34 42 Q36 26 50 26 Q64 26 66 42 Q58 33 50 35 Q42 33 34 42Z" fill="#3A2A1E" />
        <path d="M40 54 Q50 62 60 54 Q58 60 50 61 Q42 60 40 54Z" fill="#3A2A1E" />
      </g>
    </g>
  );
}

function Joseph() {
  const top = [30, 38, 46, 54, 62, 70];
  const bot = [16, 30, 44, 56, 70, 84];
  const cols = ["#D94B4B", "#FFC93C", "#3FA66B", "#3B6EA5", "#8E5BB5"];
  return (
    <g className="gc-bob">
      {cols.map((c, i) => (
        <polygon key={i} points={`${top[i]},68 ${top[i + 1]},68 ${bot[i + 1]},100 ${bot[i]},100`} fill={c} />
      ))}
      <path d="M30 68 Q50 62 70 68" stroke="#FFFFFF" strokeWidth="1" fill="none" opacity=".5" />
      <Neck />
      <Face />
      <path d="M33 44 Q31 24 50 24 Q69 24 67 44 Q64 33 50 34 Q36 33 33 44Z" fill="#3A2A1E" />
      <circle cx="37" cy="30" r="4" fill="#3A2A1E" />
      <circle cx="46" cy="25" r="4" fill="#3A2A1E" />
      <circle cx="56" cy="25" r="4" fill="#3A2A1E" />
      <circle cx="64" cy="30" r="4" fill="#3A2A1E" />
    </g>
  );
}

function Esther() {
  return (
    <g className="gc-bob">
      <path d="M28 46 Q26 22 50 22 Q74 22 72 46 Q76 72 66 90 L34 90 Q24 72 28 46Z" fill="#2E2030" />
      <path d="M14 100 Q18 70 50 66 Q82 70 86 100Z" fill="#7A5AA6" />
      <path d="M36 66 Q50 78 64 66" stroke="#FFC93C" strokeWidth="3.5" fill="none" strokeLinecap="round" />
      <circle cx="50" cy="76" r="2.6" fill="#FFC93C" />
      <Neck />
      <Face />
      <path d="M34 42 Q36 28 50 28 Q64 28 66 42 Q58 34 50 35 Q42 34 34 42Z" fill="#2E2030" />
      <path d="M36 29 L38 18 L44 25 L50 14 L56 25 L62 18 L64 29Z" fill="#FFC93C" stroke="#E0A800" strokeWidth="1" strokeLinejoin="round" />
      <circle cx="50" cy="22" r="2" fill="#D94B4B" />
      <circle cx="38" cy="24" r="1.3" fill="#3B6EA5" />
      <circle cx="62" cy="24" r="1.3" fill="#3B6EA5" />
      <circle cx="34.5" cy="52" r="2" fill="#FFC93C" />
      <circle cx="65.5" cy="52" r="2" fill="#FFC93C" />
    </g>
  );
}

function Shepherd() {
  return (
    <g>
      <g className="gc-bob">
        <path d="M16 100 Q18 68 50 64 Q82 68 84 100Z" fill="#7A6A3E" />
        <path d="M30 100 Q34 78 50 72" stroke="#5E5030" strokeWidth="3" fill="none" />
        <Neck skin={SKIN2} />
        <Face skin={SKIN2} />
        <path d="M31 46 Q29 22 50 22 Q71 22 69 46 Q68 36 64 34 Q50 28 36 34 Q32 36 31 46Z" fill="#F3EAD3" stroke="#D8CDAE" strokeWidth="1" />
        <path d="M36 28 Q50 22 64 28" stroke="#B94A3E" strokeWidth="2" fill="none" />
        <path d="M33 34 Q50 27 67 34" stroke="#B94A3E" strokeWidth="2" fill="none" />
        <path d="M33 38 Q50 32 67 38" stroke="#3A2A1E" strokeWidth="3" fill="none" />
      </g>
      <g className="gc-sway" style={{ transformOrigin: "16px 100px" }}>
        <path d="M16 100 L16 48" stroke="#6B4423" strokeWidth="4" strokeLinecap="round" />
        <path d="M16 48 Q16 38 26 42" stroke="#6B4423" strokeWidth="4" fill="none" strokeLinecap="round" />
      </g>
      <g className="gc-hop">
        <circle cx="72" cy="84" r="9" fill="#FFFFFF" stroke="#E5E1D5" strokeWidth="1" />
        <circle cx="64" cy="80" r="6" fill="#FFFFFF" stroke="#E5E1D5" strokeWidth="1" />
        <circle cx="80" cy="80" r="6" fill="#FFFFFF" stroke="#E5E1D5" strokeWidth="1" />
        <circle cx="72" cy="77" r="6.5" fill="#FFFFFF" />
        <circle cx="87" cy="82" r="5" fill="#3A2A1E" />
        <circle cx="86" cy="80.5" r="1" fill="#FFFFFF" />
        <circle cx="62" cy="68" r="0" fill="none" />
      </g>
    </g>
  );
}

export const CHARACTERS: { id: string; ru: string; de: string; Art: () => ReactNode }[] = [
  { id: "jesus", ru: "Иисус", de: "Jesus", Art: Jesus },
  { id: "mary", ru: "Мария", de: "Maria", Art: Mary },
  { id: "angel", ru: "Ангел", de: "Engel", Art: Angel },
  { id: "moses", ru: "Моисей", de: "Mose", Art: Moses },
  { id: "noah", ru: "Ной", de: "Noah", Art: Noah },
  { id: "david", ru: "Давид", de: "David", Art: David },
  { id: "daniel", ru: "Даниил", de: "Daniel", Art: Daniel },
  { id: "jonah", ru: "Иона", de: "Jona", Art: Jonah },
  { id: "samson", ru: "Самсон", de: "Simson", Art: Samson },
  { id: "joseph", ru: "Иосиф", de: "Josef", Art: Joseph },
  { id: "esther", ru: "Есфирь", de: "Ester", Art: Esther },
  { id: "shepherd", ru: "Пастух", de: "Hirte", Art: Shepherd },
];

export function CharacterArt({ id }: { id: string }) {
  const c = CHARACTERS.find((x) => x.id === id);
  if (!c) return null;
  const Art = c.Art;
  return (
    <svg viewBox="0 0 100 100" width="100%" height="100%" aria-hidden="true">
      <Art />
    </svg>
  );
}