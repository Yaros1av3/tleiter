"use client";

/**
 * Общие анимации и фон для страниц входа и регистрации.
 * Классы lp-* живут только здесь (подключается через <AuthFx />).
 */
const CSS = `
@keyframes lp-rise { from { opacity: 0; transform: translateY(18px); } to { opacity: 1; transform: none; } }
@keyframes lp-float-a { 0%,100% { transform: translate3d(0,0,0); } 50% { transform: translate3d(18px,24px,0); } }
@keyframes lp-float-b { 0%,100% { transform: translate3d(0,0,0); } 50% { transform: translate3d(-22px,-16px,0); } }
@keyframes lp-pulse { 0% { box-shadow: 0 0 0 0 rgba(255,201,60,.55); } 70% { box-shadow: 0 0 0 9px rgba(255,201,60,0); } 100% { box-shadow: 0 0 0 0 rgba(255,201,60,0); } }
@keyframes lp-underline { from { transform: scaleX(0); } to { transform: scaleX(1); } }
@keyframes lp-arrow { 0%,100% { transform: translateX(0); } 50% { transform: translateX(4px); } }
@keyframes lp-logo { 0% { opacity: 0; transform: scale(.82) rotate(-6deg); } 100% { opacity: 1; transform: none; } }
@keyframes lp-shine { 0% { transform: translateX(-120%) skewX(-20deg); } 55%,100% { transform: translateX(300%) skewX(-20deg); } }

.lp-rise { animation: lp-rise .9s cubic-bezier(.22,.8,.3,1) both !important; animation-delay: var(--d, 0ms) !important; }
.lp-form > * { animation: lp-rise .85s cubic-bezier(.22,.8,.3,1) both !important; animation-delay: calc(520ms + var(--li, 0) * 90ms) !important; }
.lp-form > *:nth-child(1) { --li: 0; } .lp-form > *:nth-child(2) { --li: 1; } .lp-form > *:nth-child(3) { --li: 2; }
.lp-form > *:nth-child(4) { --li: 3; } .lp-form > *:nth-child(5) { --li: 4; } .lp-form > *:nth-child(6) { --li: 5; }
.lp-form > *:nth-child(7) { --li: 6; } .lp-form > *:nth-child(8) { --li: 7; } .lp-form > *:nth-child(9) { --li: 8; }
.lp-form > *:nth-child(10) { --li: 9; } .lp-form > *:nth-child(n+11) { --li: 10; }
.lp-blob-a { animation: lp-float-a 11s ease-in-out infinite; }
.lp-blob-b { animation: lp-float-b 13s ease-in-out infinite; }
.lp-dot { animation: lp-pulse 2.8s ease-out infinite; }
.lp-ul { transform-origin: left center; transform: scaleX(0); animation: lp-underline 1s cubic-bezier(.22,.8,.3,1) .9s forwards; }
.lp-arrow { animation: lp-arrow 2.2s ease-in-out infinite; }
.lp-logo { animation: lp-logo .9s cubic-bezier(.22,.8,.3,1) both; }
.lp-btn { position: relative; overflow: hidden; transition: box-shadow .5s ease; }
.lp-btn:not(:disabled):hover { box-shadow: 0 12px 30px rgba(255,201,60,.38); }
.lp-btn::after { content: ""; position: absolute; inset: 0; width: 35%; background: linear-gradient(90deg, transparent, rgba(255,201,60,.25), transparent); animation: lp-shine 5s ease-in-out 2.6s infinite; pointer-events: none; }
.lp-field input:focus { box-shadow: 0 0 0 4px rgba(255,201,60,.35), 0 6px 18px rgba(255,201,60,.18); }

@media (prefers-reduced-motion: reduce) {
  .lp-rise, .lp-form > *, .lp-ul, .lp-logo { animation-duration: .01s !important; animation-delay: 0s !important; }
  .lp-blob-a, .lp-blob-b, .lp-dot, .lp-arrow, .lp-btn::after { animation: none !important; }
}
`;

export default function AuthFx() {
  return (
    <>
      <style>{CSS}</style>
      <div
        aria-hidden
        className="lp-blob-a pointer-events-none absolute -left-24 -top-16 -z-10 h-72 w-72 rounded-full bg-[#FFC93C]/25 blur-3xl"
      />
      <div
        aria-hidden
        className="lp-blob-b pointer-events-none absolute -right-28 bottom-[8%] -z-10 h-72 w-72 rounded-full bg-[#FF9D3C]/20 blur-3xl"
      />
    </>
  );
}