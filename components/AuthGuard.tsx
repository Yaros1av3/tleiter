"use client";

import Image from "next/image";
import {
  useEffect,
  useState,
  type ReactNode,
} from "react";
import { usePathname, useRouter } from "next/navigation";
import {
  ArrowRight,
  CheckCircle2,
  KeyRound,
  LockKeyhole,
  LogIn,
  UserRoundPlus,
} from "lucide-react";

import { supabase } from "@/lib/supabase";

type AuthGuardProps = {
  children: ReactNode;
};

type Language = "de" | "ru";

const publicRoutes = [
  "/login",
  "/register",
  "/forgot-password",
];

const recoveryRoute = "/update-password";

/*
 * Публичные страницы форм (/f/...) открываются без входа:
 * по ссылке их заполняют подростки.
 */
export default function AuthGuard({
  children,
}: AuthGuardProps) {
  const pathname = usePathname();

  if (
    pathname.startsWith("/camp-join") ||
    pathname.startsWith("/f/") ||
    pathname === "/t" ||
    pathname.startsWith("/t/")
  ) {
    return <>{children}</>;
  }

  return <AuthGuardInner>{children}</AuthGuardInner>;
}

function AuthGuardInner({
  children,
}: AuthGuardProps) {
  const router = useRouter();
  const pathname = usePathname();

  const [checking, setChecking] =
    useState(true);

  const [sessionExists, setSessionExists] =
    useState(false);

  useEffect(() => {
    let mounted = true;

    async function checkSession() {
      const {
        data: { session },
      } = await supabase.auth.getSession();

      if (!mounted) {
        return;
      }

      const isPublicRoute =
        publicRoutes.includes(pathname);

      const isRecoveryRoute =
        pathname === recoveryRoute;

      if (!session) {
        setSessionExists(false);

        if (
          isPublicRoute ||
          isRecoveryRoute
        ) {
          setChecking(false);
          return;
        }

        /*
         * The root page is now the public landing page.
         * Other protected pages still go to Login.
         */
        if (pathname !== "/") {
          router.replace(`/login?next=${encodeURIComponent(pathname)}`);
          return;
        }

        setChecking(false);
        return;
      }

      setSessionExists(true);

      /*
       * The recovery page must remain accessible
       * after clicking the Supabase reset link.
       */
      if (isRecoveryRoute) {
        setChecking(false);
        return;
      }

      /*
       * Authenticated users should not see
       * Login, Register or Forgot Password.
       */
      if (isPublicRoute) {
        router.replace("/");
        return;
      }

      /*
       * Гость лагеря (пришёл по ссылке-приглашению) видит только T-Camp и настройки.
       */
      const { data: isGuest } = await supabase.rpc("is_camp_guest");

      if (!mounted) {
        return;
      }

      if (
        isGuest === true &&
        pathname !== "/camps" &&
        !pathname.startsWith("/camps/") &&
        pathname !== "/settings"
      ) {
        router.replace("/camps");
        return;
      }

      setChecking(false);
    }

    checkSession();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange(
      (event, session) => {
        if (!mounted) {
          return;
        }

        /*
         * Supabase uses PASSWORD_RECOVERY when
         * the user opens the password-reset link.
         */
        if (
          event === "PASSWORD_RECOVERY" &&
          pathname === recoveryRoute
        ) {
          setSessionExists(true);
          setChecking(false);
          return;
        }

        /*
         * Never interrupt the recovery page
         * while the session is being established.
         */
        if (pathname === recoveryRoute) {
          setChecking(false);
          return;
        }

        if (!session) {
          setSessionExists(false);

          if (
            publicRoutes.includes(pathname) ||
            pathname === "/"
          ) {
            setChecking(false);
            return;
          }

          router.replace(`/login?next=${encodeURIComponent(pathname)}`);
          return;
        }

        setSessionExists(true);

        if (
          publicRoutes.includes(pathname)
        ) {
          router.replace("/");
        }
      },
    );

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, [pathname, router]);

  if (checking) {
    return <LoadingScreen />;
  }

  /*
   * Public homepage for visitors.
   * The authenticated homepage remains unchanged.
   */
  if (
    pathname === "/" &&
    !sessionExists
  ) {
    return <PublicLanding />;
  }

  return <>{children}</>;
}

function LoadingScreen() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-[#f7f7f6] px-6">
      <div className="flex flex-col items-center">
        <div className="relative h-16 w-16">
          <Image
            src="/tlite-logo.png"
            alt="TLight"
            fill
            priority
            sizes="64px"
            className="object-contain"
          />
        </div>

        <div className="mt-4 flex items-center gap-2 text-sm font-medium text-[#687585]">
          <span className="h-4 w-4 animate-spin rounded-full border-2 border-[#d8dce1] border-t-[#111820]" />
          <span>TLight</span>
        </div>
      </div>
    </main>
  );
}

const LANDING_CSS = `
@keyframes lp-rise { from { opacity: 0; transform: translateY(18px); } to { opacity: 1; transform: none; } }
@keyframes lp-float-a { 0%,100% { transform: translate3d(0,0,0); } 50% { transform: translate3d(18px,24px,0); } }
@keyframes lp-float-b { 0%,100% { transform: translate3d(0,0,0); } 50% { transform: translate3d(-22px,-16px,0); } }
@keyframes lp-pulse { 0% { box-shadow: 0 0 0 0 rgba(255,201,60,.55); } 70% { box-shadow: 0 0 0 9px rgba(255,201,60,0); } 100% { box-shadow: 0 0 0 0 rgba(255,201,60,0); } }
@keyframes lp-underline { from { transform: scaleX(0); } to { transform: scaleX(1); } }
@keyframes lp-fill { from { width: 0; } to { width: 72%; } }
@keyframes lp-spin { to { transform: rotate(360deg); } }
@keyframes lp-shine { 0% { transform: translateX(-120%) skewX(-20deg); } 55%,100% { transform: translateX(260%) skewX(-20deg); } }
@keyframes lp-arrow { 0%,100% { transform: translateX(0); } 50% { transform: translateX(4px); } }
@keyframes lp-logo { 0% { opacity: 0; transform: scale(.82) rotate(-6deg); } 100% { opacity: 1; transform: none; } }

.lp-rise { animation: lp-rise .9s cubic-bezier(.22,.8,.3,1) both !important; animation-delay: var(--d, 0ms) !important; }
.lp-blob-a { animation: lp-float-a 11s ease-in-out infinite; }
.lp-blob-b { animation: lp-float-b 13s ease-in-out infinite; }
.lp-dot { animation: lp-pulse 2.8s ease-out infinite; }
.lp-ul { transform-origin: left center; transform: scaleX(0); animation: lp-underline 1s cubic-bezier(.22,.8,.3,1) 1s forwards; }
.lp-bar { width: 0; animation: lp-fill 1.8s cubic-bezier(.22,.8,.3,1) 1.2s forwards; }
.lp-orbit { animation: lp-spin 26s linear infinite; }
.lp-shine::after { content: ""; position: absolute; inset: 0; width: 40%; background: linear-gradient(90deg, transparent, rgba(255,201,60,.22), transparent); animation: lp-shine 5s ease-in-out 2.4s infinite; pointer-events: none; }
.lp-arrow { animation: lp-arrow 2.2s ease-in-out infinite; }
.lp-logo { animation: lp-logo .9s cubic-bezier(.22,.8,.3,1) both; }
.lp-benefit { transition: transform .35s ease, box-shadow .35s ease; }
.lp-benefit:hover { transform: translateY(-3px); }

@media (prefers-reduced-motion: reduce) {
  .lp-rise, .lp-ul, .lp-bar, .lp-logo { animation-duration: .01s !important; animation-delay: 0s !important; }
  .lp-blob-a, .lp-blob-b, .lp-dot, .lp-orbit, .lp-arrow, .lp-shine::after { animation: none !important; }
}
`;

function PublicLanding() {
  const router = useRouter();

  const [language, setLanguage] =
    useState<Language>("de");

  const isRu = language === "ru";

  return (
    <main className="relative min-h-screen overflow-hidden bg-[#FAF8F3] px-4 py-6">
      <style>{LANDING_CSS}</style>

      {/* Мягкие жёлтые пятна фона */}
      <div
        aria-hidden
        className="lp-blob-a pointer-events-none absolute -right-24 -top-20 h-72 w-72 rounded-full bg-[#FFC93C]/30 blur-3xl"
      />
      <div
        aria-hidden
        className="lp-blob-b pointer-events-none absolute -left-28 top-[46%] h-72 w-72 rounded-full bg-[#FF9D3C]/20 blur-3xl"
      />

      <div className="relative mx-auto flex min-h-[calc(100vh-3rem)] w-full max-w-[430px] flex-col">

        {/* Header */}
        <header
          className="lp-rise flex items-center justify-between px-1"
          style={{ ["--d" as string]: "0ms" }}
        >
          <div className="flex items-center gap-3">
            <Image
              src="/tlite-logo.png"
              alt="TLight"
              width={52}
              height={52}
              priority
              className="lp-logo h-[52px] w-[52px] rounded-[15px] shadow-[0_6px_18px_rgba(255,201,60,0.35)]"
            />

            <div>
              <div className="text-[27px] font-bold leading-none tracking-[-0.04em] text-[#1B2431]">
                TLight
              </div>

              <div className="mt-1 text-[11px] font-medium tracking-[0.04em] text-[#8a8678]">
                TEAM WORKSPACE
              </div>
            </div>
          </div>

          <div className="flex rounded-full border border-[#ece6d6] bg-white p-1 shadow-[0_3px_12px_rgba(27,36,49,0.05)]">
            <button
              type="button"
              onClick={() => setLanguage("de")}
              className={`min-h-9 rounded-full px-3.5 text-xs font-semibold transition-all duration-500 ${
                !isRu
                  ? "bg-[#1B2431] text-[#FFC93C] shadow-sm"
                  : "text-neutral-400"
              }`}
            >
              DE
            </button>

            <button
              type="button"
              onClick={() => setLanguage("ru")}
              className={`min-h-9 rounded-full px-3.5 text-xs font-semibold transition-all duration-500 ${
                isRu
                  ? "bg-[#1B2431] text-[#FFC93C] shadow-sm"
                  : "text-neutral-400"
              }`}
            >
              RU
            </button>
          </div>
        </header>

        {/* Main content */}
        <section className="flex flex-1 flex-col justify-center py-12">

          <div
            className="lp-rise mb-5 inline-flex w-fit items-center gap-2 rounded-full border border-[#f1e2b3] bg-white px-3.5 py-2 shadow-[0_3px_12px_rgba(27,36,49,0.04)]"
            style={{ ["--d" as string]: "150ms" }}
          >
            <span className="lp-dot h-2 w-2 rounded-full bg-[#FFC93C]" />

            <span className="text-[11px] font-semibold tracking-[0.07em] text-[#6b6757]">
              {isRu
                ? "ВАШЕ ОБЩЕЕ ПРОСТРАНСТВО"
                : "EIN GEMEINSAMER ORT"}
            </span>
          </div>

          <h1
            className="lp-rise max-w-[390px] text-[43px] font-bold leading-[0.98] tracking-[-0.055em] text-[#1B2431]"
            style={{ ["--d" as string]: "300ms" }}
          >
            {isRu ? (
              <>
                Служение.
                <br />
                Команда.
                <br />
                <span className="relative inline-block">
                  В одном месте.
                  <span className="lp-ul absolute -bottom-1 left-0 h-[7px] w-full rounded-full bg-[#FFC93C]/80" />
                </span>
              </>
            ) : (
              <>
                Dienst.
                <br />
                Team.
                <br />
                <span className="relative inline-block">
                  Ein Ort.
                  <span className="lp-ul absolute -bottom-1 left-0 h-[7px] w-full rounded-full bg-[#FFC93C]/80" />
                </span>
              </>
            )}
          </h1>

          <p
            className="lp-rise mt-6 max-w-[360px] text-[17px] leading-7 text-[#6b6757]"
            style={{ ["--d" as string]: "450ms" }}
          >
            {isRu
              ? "TLight помогает команде организовывать служения, задачи, материалы и общие планы без лишней сложности."
              : "TLight hilft deinem Team, Dienste, Aufgaben, Materialien und gemeinsame Pläne einfach an einem Ort zu organisieren."}
          </p>

          {/* Visual card */}
          <div
            className="lp-rise lp-shine relative mt-8 overflow-hidden rounded-[28px] bg-[#1B2431] p-5 text-white shadow-[0_16px_38px_rgba(27,36,49,0.2)]"
            style={{ ["--d" as string]: "600ms" }}
          >
            <div className="lp-orbit absolute -right-12 -top-12 h-40 w-40 rounded-full border border-white/10">
              <span className="absolute left-1/2 top-0 h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#FFC93C] shadow-[0_0_12px_rgba(255,201,60,0.9)]" />
            </div>
            <div className="absolute -right-5 -top-5 h-24 w-24 rounded-full border border-[#FFC93C]/20" />

            <div className="relative">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-semibold uppercase tracking-[0.16em] text-white/45">
                  TLight
                </span>

                <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#FFC93C]/15 text-[#FFC93C]">
                  <KeyRound
                    size={15}
                    strokeWidth={1.8}
                  />
                </div>
              </div>

              <div className="mt-8 text-[22px] font-semibold tracking-[-0.03em]">
                {isRu
                  ? "Меньше хаоса."
                  : "Weniger Chaos."}
              </div>

              <div className="mt-1 text-[22px] font-semibold tracking-[-0.03em] text-[#FFC93C]">
                {isRu
                  ? "Больше движения."
                  : "Mehr Fortschritt."}
              </div>

              <div className="mt-7 flex items-center gap-2">
                <div className="h-2 flex-1 overflow-hidden rounded-full bg-white/10">
                  <div className="lp-bar h-full rounded-full bg-gradient-to-r from-[#FFC93C] to-[#FF9D3C]" />
                </div>

                <span className="text-[11px] font-semibold text-[#FFC93C]">
                  72%
                </span>
              </div>

              <div className="mt-2 text-[11px] text-white/45">
                {isRu
                  ? "Общие задачи команды"
                  : "Gemeinsame Teamaufgaben"}
              </div>
            </div>
          </div>

          {/* Actions */}
          <div className="mt-6 space-y-3">
            <button
              type="button"
              onClick={() => router.push("/login")}
              className="lp-rise group flex h-[62px] w-full items-center justify-center gap-3 rounded-full bg-[#1B2431] text-[16px] font-semibold text-white shadow-[0_10px_26px_rgba(27,36,49,0.2)] transition-shadow duration-500 hover:shadow-[0_12px_30px_rgba(255,201,60,0.35)]"
              style={{ ["--d" as string]: "800ms" }}
            >
              <LogIn
                size={19}
                strokeWidth={1.9}
                className="text-[#FFC93C]"
              />

              <span>
                {isRu
                  ? "Войти в аккаунт"
                  : "Anmelden"}
              </span>

              <ArrowRight
                size={19}
                strokeWidth={2}
                className="lp-arrow text-[#FFC93C]"
              />
            </button>

            <button
              type="button"
              onClick={() => router.push("/register")}
              className="lp-rise flex h-[62px] w-full items-center justify-center gap-3 rounded-full border-2 border-[#FFC93C] bg-white text-[16px] font-semibold text-[#1B2431] shadow-[0_3px_12px_rgba(255,201,60,0.15)] transition-colors duration-500 hover:bg-[#FFF8E1]"
              style={{ ["--d" as string]: "950ms" }}
            >
              <UserRoundPlus
                size={19}
                strokeWidth={1.9}
                className="text-[#FF9D3C]"
              />

              <span>
                {isRu
                  ? "Создать аккаунт"
                  : "Konto erstellen"}
              </span>
            </button>
          </div>
        </section>

        {/* Benefits */}
        <section className="border-t border-[#ece6d6] pt-5">
          <div className="grid grid-cols-3 gap-3">
            <LandingBenefit
              delay={1100}
              icon={<CheckCircle2 size={16} strokeWidth={1.8} />}
              text={
                isRu
                  ? "Задачи"
                  : "Aufgaben"
              }
            />

            <LandingBenefit
              delay={1250}
              icon={<LockKeyhole size={16} strokeWidth={1.8} />}
              text={
                isRu
                  ? "Безопасно"
                  : "Sicher"
              }
            />

            <LandingBenefit
              delay={1400}
              icon={<KeyRound size={16} strokeWidth={1.8} />}
              text={
                isRu
                  ? "Команда"
                  : "Team"
              }
            />
          </div>

          <p
            className="lp-rise mt-5 text-center text-[11px] leading-5 text-[#9a9484]"
            style={{ ["--d" as string]: "1550ms" }}
          >
            {isRu
              ? "TLight — рабочее пространство для команды служения"
              : "TLight — dein Workspace für den gemeinsamen Dienst"}
          </p>
        </section>
      </div>
    </main>
  );
}

function LandingBenefit({
  icon,
  text,
  delay = 0,
}: {
  icon: ReactNode;
  text: string;
  delay?: number;
}) {
  return (
    <div
      className="lp-rise flex flex-col items-center gap-2 text-center"
      style={{ ["--d" as string]: `${delay}ms` }}
    >
      <div className="lp-benefit flex h-9 w-9 items-center justify-center rounded-xl bg-[#FFF3CC] text-[#B7791F] shadow-[0_3px_12px_rgba(255,201,60,0.25)]">
        {icon}
      </div>

      <span className="text-[11px] font-semibold text-[#6b6757]">
        {text}
      </span>
    </div>
  );
}