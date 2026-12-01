"use client";

import {
  FormEvent,
  useState,
} from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  LockKeyhole,
  Mail,
  ShieldCheck,
} from "lucide-react";

import { supabase } from "@/lib/supabase";
import AuthFx from "@/components/AuthFx";

type Language = "de" | "ru";

export default function LoginPage() {
  const router = useRouter();

  const [language, setLanguage] =
    useState<Language>("de");

  const [email, setEmail] =
    useState("");

  const [password, setPassword] =
    useState("");

  const [showPassword, setShowPassword] =
    useState(false);

  const [loading, setLoading] =
    useState(false);

  const [error, setError] =
    useState("");

  const [focusedField, setFocusedField] =
    useState<"email" | "password" | null>(null);

  const isRu = language === "ru";

  async function handleLogin(
    event: FormEvent<HTMLFormElement>,
  ) {
    event.preventDefault();

    setError("");

    const cleanEmail = email.trim();

    if (!cleanEmail) {
      setError(
        isRu
          ? "Пожалуйста, введи E-Mail."
          : "Bitte gib deine E-Mail-Adresse ein.",
      );
      return;
    }

    if (!password) {
      setError(
        isRu
          ? "Пожалуйста, введи пароль."
          : "Bitte gib dein Passwort ein.",
      );
      return;
    }

    setLoading(true);

    const { error: loginError } =
      await supabase.auth.signInWithPassword({
        email: cleanEmail,
        password,
      });

    if (loginError) {
      setError(
        isRu
          ? "E-Mail или пароль указаны неверно."
          : "E-Mail-Adresse oder Passwort ist falsch.",
      );

      setLoading(false);
      return;
    }

    // после входа возвращаем туда, куда человек шёл (например, по ссылке на проект)
    const next = new URLSearchParams(window.location.search).get("next");
    router.push(next && next.startsWith("/") && !next.startsWith("//") ? next : "/");
    router.refresh();
  }

  function goToForgotPassword() {
    router.push("/forgot-password");
  }

  function goToRegister() {
    const next = new URLSearchParams(window.location.search).get("next");
    router.push(next ? `/register?next=${encodeURIComponent(next)}` : "/register");
  }

  return (
    <main className="relative isolate min-h-screen overflow-hidden bg-[#faf8f3] px-4 py-6">
      <AuthFx />
      <span aria-hidden className="pointer-events-none absolute right-0 top-0 -z-10 h-28 w-28 bg-[#ffc93c] [clip-path:polygon(0_0,100%_0,100%_100%)]" />
      <div className="mx-auto flex min-h-[calc(100vh-3rem)] w-full max-w-[430px] items-center">
        <div className="w-full">

          {/* ─────────────────────────────
              TOP
          ───────────────────────────── */}

          <div className="lp-rise mb-8 flex items-center justify-between px-1" style={{ ["--d" as string]: "0ms" }}>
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
                <div className="text-[27px] font-bold leading-none tracking-[-0.04em] text-[#1b2431]">
                  TLight
                </div>

                <div className="mt-1 text-[11px] font-medium tracking-[0.04em] text-[#8f897a]">
                  TEAM WORKSPACE
                </div>
              </div>
            </div>

            {/* Language */}
            <div className="flex rounded-full border border-neutral-200 bg-white p-1 shadow-[0_3px_12px_rgba(27,36,49,0.05)]">
              <button
                type="button"
                onClick={() => setLanguage("de")}
                className={`min-h-9 rounded-full px-3.5 text-xs font-semibold transition ${
                  !isRu
                    ? "bg-[#1b2431] text-[#ffc93c] shadow-sm"
                    : "text-neutral-400"
                }`}
              >
                DE
              </button>

              <button
                type="button"
                onClick={() => setLanguage("ru")}
                className={`min-h-9 rounded-full px-3.5 text-xs font-semibold transition ${
                  isRu
                    ? "bg-[#1b2431] text-[#ffc93c] shadow-sm"
                    : "text-neutral-400"
                }`}
              >
                RU
              </button>
            </div>
          </div>

          {/* ─────────────────────────────
              INTRO
          ───────────────────────────── */}

          <div>
            <div className="lp-rise mb-4 inline-flex items-center gap-2 rounded-full border border-[#f1e2b3] bg-white px-3.5 py-2 shadow-[0_3px_12px_rgba(27,36,49,0.04)]"
              style={{ ["--d" as string]: "150ms" }}>
              <div className="lp-dot flex h-5 w-5 items-center justify-center rounded-full bg-[#1b2431] text-[#ffc93c]">
                <LockKeyhole size={11} strokeWidth={2.2} />
              </div>

              <span className="text-[11px] font-semibold tracking-[0.06em] text-[#6f6a5c]">
                {isRu
                  ? "ЗАЩИЩЁННЫЙ ДОСТУП"
                  : "GESCHÜTZTER ZUGANG"}
              </span>
            </div>

            <h1 className="lp-rise text-[34px] font-bold leading-[1.04] tracking-[-0.045em] text-[#1b2431]" style={{ ["--d" as string]: "280ms" }}>
              {isRu
                ? "С возвращением"
                : "Willkommen zurück"}
            </h1>

            <p className="lp-rise mt-3 max-w-[370px] text-[16px] leading-6 text-[#6f6a5c]" style={{ ["--d" as string]: "400ms" }}>
              {isRu
                ? "Войди в свой аккаунт TLight и продолжи работу команды."
                : "Melde dich bei TLight an und arbeite weiter mit deinem Team."}
            </p>
          </div>

          {/* ─────────────────────────────
              FORM
          ───────────────────────────── */}

          <form
            onSubmit={handleLogin}
            className="lp-form lp-field mt-8 space-y-5"
          >

            {/* Email */}
            <div>
              <label
                htmlFor="email"
                className="mb-2 block px-1 text-[14px] font-semibold text-[#3a3a35]"
              >
                E-Mail
              </label>

              <div
                className={`relative transition ${
                  focusedField === "email"
                    ? ""
                    : ""
                }`}
              >
                <Mail
                  size={19}
                  strokeWidth={1.9}
                  className={`absolute left-5 top-1/2 -translate-y-1/2 transition ${
                    focusedField === "email"
                      ? "text-[#1b2431]"
                      : "text-[#b3ac9a]"
                  }`}
                />

                <input
                  id="email"
                  type="email"
                  value={email}
                  onChange={(event) =>
                    setEmail(event.target.value)
                  }
                  onFocus={() =>
                    setFocusedField("email")
                  }
                  onBlur={() =>
                    setFocusedField(null)
                  }
                  placeholder="name@example.com"
                  autoComplete="email"
                  inputMode="email"
                  className={`h-[62px] w-full rounded-[18px] border bg-white pl-13 pr-5 text-[16px] text-[#1b2431] shadow-[0_2px_8px_rgba(27,36,49,0.03)] outline-none transition placeholder:text-[#b3ac9a] ${
                    focusedField === "email"
                      ? "border-[#1b2431] ring-4 ring-[#ffc93c]/40"
                      : "border-[#ddd5c0]"
                  }`}
                />
              </div>
            </div>

            {/* Password */}
            <div>
              <div className="mb-2 flex items-center justify-between px-1">
                <label
                  htmlFor="password"
                  className="text-[14px] font-semibold text-[#3a3a35]"
                >
                  {isRu
                    ? "Пароль"
                    : "Passwort"}
                </label>

                <button
                  type="button"
                  onClick={goToForgotPassword}
                  className="text-[13px] font-semibold text-[#6f6a5c] transition active:opacity-60"
                >
                  {isRu
                    ? "Забыли пароль?"
                    : "Passwort vergessen?"}
                </button>
              </div>

              <div
                className={`relative transition ${
                  focusedField === "password"
                    ? ""
                    : ""
                }`}
              >
                <LockKeyhole
                  size={19}
                  strokeWidth={1.9}
                  className={`absolute left-5 top-1/2 -translate-y-1/2 transition ${
                    focusedField === "password"
                      ? "text-[#1b2431]"
                      : "text-[#b3ac9a]"
                  }`}
                />

                <input
                  id="password"
                  type={
                    showPassword
                      ? "text"
                      : "password"
                  }
                  value={password}
                  onChange={(event) =>
                    setPassword(event.target.value)
                  }
                  onFocus={() =>
                    setFocusedField("password")
                  }
                  onBlur={() =>
                    setFocusedField(null)
                  }
                  placeholder={
                    isRu
                      ? "Введите пароль"
                      : "Passwort eingeben"
                  }
                  autoComplete="current-password"
                  className={`h-[62px] w-full rounded-[18px] border bg-white pl-13 pr-[62px] text-[16px] text-[#1b2431] shadow-[0_2px_8px_rgba(27,36,49,0.03)] outline-none transition placeholder:text-[#b3ac9a] ${
                    focusedField === "password"
                      ? "border-[#1b2431] ring-4 ring-[#ffc93c]/40"
                      : "border-[#ddd5c0]"
                  }`}
                />

                <button
                  type="button"
                  onClick={() =>
                    setShowPassword(
                      (value) => !value,
                    )
                  }
                  className="absolute right-2 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-xl text-[#6f6a5c] transition"
                  aria-label={
                    showPassword
                      ? isRu
                        ? "Скрыть пароль"
                        : "Passwort ausblenden"
                      : isRu
                        ? "Показать пароль"
                        : "Passwort anzeigen"
                  }
                >
                  {showPassword ? (
                    <EyeOff size={20} />
                  ) : (
                    <Eye size={20} />
                  )}
                </button>
              </div>
            </div>

            {/* Error */}
            {error && (
              <div
                role="alert"
                className="flex items-start gap-3 rounded-[17px] border border-red-200 bg-red-50 px-4 py-3.5 text-sm leading-5 text-red-700"
              >
                <div className="mt-0.5 shrink-0">
                  <div className="h-2 w-2 rounded-full bg-red-500" />
                </div>

                <span>{error}</span>
              </div>
            )}

            {/* Submit */}
            <button
              type="submit"
              disabled={loading}
              className="lp-btn group mt-2 flex h-[62px] w-full items-center justify-center gap-3 rounded-full bg-[#1b2431] text-[16px] font-semibold text-white shadow-[0_8px_24px_rgba(27,36,49,0.14)] transition disabled:cursor-not-allowed disabled:opacity-60"
            >
              {loading ? (
                <>
                  <span className="h-5 w-5 animate-spin rounded-full border-2 border-white/30 border-t-white" />

                  <span>
                    {isRu
                      ? "Выполняем вход..."
                      : "Anmeldung läuft..."}
                  </span>
                </>
              ) : (
                <>
                  <span>
                    {isRu
                      ? "Войти"
                      : "Anmelden"}
                  </span>

                  <ArrowRight
                    size={20}
                    color="#ffc93c"
                    strokeWidth={2}
                    className="lp-arrow"
                  />
                </>
              )}
            </button>
          </form>

          {/* ─────────────────────────────
              SECURITY INFO
          ───────────────────────────── */}

          <div className="lp-rise mt-6 flex items-center justify-center gap-2 text-center text-[12px] text-[#8f897a]" style={{ ["--d" as string]: "1500ms" }}>
            <ShieldCheck
              size={15}
              strokeWidth={1.8}
            />

            <span>
              {isRu
                ? "Твои данные защищены"
                : "Deine Daten sind geschützt"}
            </span>
          </div>

          {/* ─────────────────────────────
              REGISTER
          ───────────────────────────── */}

          <div className="lp-rise mt-7 rounded-[20px] border-2 border-[#ffc93c]/60 bg-white px-5 py-4 shadow-[0_3px_14px_rgba(27,36,49,0.04)]"
            style={{ ["--d" as string]: "1650ms" }}>
            <div className="flex items-center justify-between gap-4">
              <div className="min-w-0">
                <p className="text-[13px] font-medium text-[#8f897a]">
                  {isRu
                    ? "Новый в TLight?"
                    : "Neu bei TLight?"}
                </p>

                <p className="mt-0.5 text-[14px] font-semibold text-[#1b2431]">
                  {isRu
                    ? "Создай свой аккаунт"
                    : "Erstelle dein Konto"}
                </p>
              </div>

              <button
                type="button"
                onClick={goToRegister}
                className="flex h-10 shrink-0 items-center gap-2 rounded-full bg-[#fff4d1] px-4 text-[13px] font-semibold text-[#1b2431] transition"
              >
                {isRu
                  ? "Регистрация"
                  : "Registrieren"}

                <ArrowRight
                  size={15}
                  strokeWidth={2.2}
                />
              </button>
            </div>
          </div>

          {/* ─────────────────────────────
              TRUST POINTS
          ───────────────────────────── */}

          <div className="lp-rise mt-6 grid grid-cols-2 gap-3" style={{ ["--d" as string]: "1800ms" }}>
            <div className="rounded-[17px] border border-[#e9e3d3] bg-[#fffdf8] px-3.5 py-3">
              <div className="flex items-center gap-2">
                <CheckCircle2
                  size={15}
                  strokeWidth={1.8}
                  className="text-[#6f6a5c]"
                />

                <span className="text-[11px] font-semibold text-[#6f6a5c]">
                  {isRu
                    ? "Простой доступ"
                    : "Einfacher Zugang"}
                </span>
              </div>
            </div>

            <div className="rounded-[17px] border border-[#e9e3d3] bg-[#fffdf8] px-3.5 py-3">
              <div className="flex items-center gap-2">
                <ShieldCheck
                  size={15}
                  strokeWidth={1.8}
                  className="text-[#6f6a5c]"
                />

                <span className="text-[11px] font-semibold text-[#6f6a5c]">
                  {isRu
                    ? "Geschützt"
                    : "Geschützt"}
                </span>
              </div>
            </div>
          </div>

        </div>
      </div>
    </main>
  );
}