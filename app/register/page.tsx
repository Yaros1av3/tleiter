"use client";

import {
  FormEvent,
  useMemo,
  useState,
} from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  Check,
  CheckCircle2,
  Eye,
  EyeOff,
  Info,
  LockKeyhole,
  Mail,
  Phone,
  Cake,
  ShieldCheck,
  UserRound,
} from "lucide-react";

import { supabase } from "@/lib/supabase";
import AuthFx from "@/components/AuthFx";

type Language = "de" | "ru";

const MONTHS_RU = ["Январь","Февраль","Март","Апрель","Май","Июнь","Июль","Август","Сентябрь","Октябрь","Ноябрь","Декабрь"];
const MONTHS_DE = ["Januar","Februar","März","April","Mai","Juni","Juli","August","September","Oktober","November","Dezember"];

export default function RegisterPage() {
  const router = useRouter();

  const [language, setLanguage] =
    useState<Language>("de");

  const [firstName, setFirstName] =
    useState("");

  const [lastName, setLastName] =
    useState("");

  const [phone, setPhone] =
    useState("");

  const [bDay, setBDay] = useState("");
  const [bMonth, setBMonth] = useState("");
  const [bYear, setBYear] = useState("");

  const [langs, setLangs] = useState<string[]>([]);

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
    useState<string | null>(null);

  const isRu = language === "ru";

  /* ─────────────────────────────
     PASSWORD STRENGTH
  ───────────────────────────── */

  const passwordChecks = useMemo(() => {
    return {
      length: password.length >= 8,
      letter: /[A-Za-zА-Яа-яÄÖÜäöüß]/.test(
        password,
      ),
      number: /\d/.test(password),
      special: /[^A-Za-zА-Яа-яÄÖÜäöüß0-9]/.test(
        password,
      ),
    };
  }, [password]);

  const passwordScore = Object.values(
    passwordChecks,
  ).filter(Boolean).length;

  const passwordStrength =
    passwordScore === 0
      ? "empty"
      : passwordScore === 1
        ? "weak"
        : passwordScore === 2
          ? "medium"
          : passwordScore === 3
            ? "good"
            : "strong";

  const passwordStrengthLabel = {
    empty: "",
    weak: isRu ? "Слабый" : "Schwach",
    medium: isRu ? "Средний" : "Mittel",
    good: isRu ? "Хороший" : "Gut",
    strong: isRu ? "Сильный" : "Stark",
  }[passwordStrength];

  const passwordStrengthColor = {
    empty: "bg-[#e5e7e9]",
    weak: "bg-[#c96b6b]",
    medium: "bg-[#c9a55c]",
    good: "bg-[#879b73]",
    strong: "bg-[#526d5b]",
  }[passwordStrength];

  const passwordTextColor = {
    empty: "text-[#9aa2ab]",
    weak: "text-[#a45252]",
    medium: "text-[#9b7b35]",
    good: "text-[#647d52]",
    strong: "text-[#526d5b]",
  }[passwordStrength];

  /* ─────────────────────────────
     REGISTER
  ───────────────────────────── */

  async function handleRegister(
    event: FormEvent<HTMLFormElement>,
  ) {
    event.preventDefault();

    setError("");

    const cleanFirst = firstName.trim();
    const cleanLast = lastName.trim();
    const cleanName = `${cleanFirst} ${cleanLast}`.trim();
    const cleanEmail = email.trim();
    const cleanPhone = phone.trim();

    let birthDate = "";
    if (bDay || bMonth || bYear) {
      if (!bDay || !bMonth || !bYear) {
        setError(
          isRu
            ? "Укажи дату рождения полностью (день, месяц, год) или оставь пустой."
            : "Bitte gib das Geburtsdatum vollständig an (Tag, Monat, Jahr) oder lass es leer.",
        );
        return;
      }
      const d = Number(bDay);
      const m = Number(bMonth);
      const y = Number(bYear);
      const test = new Date(y, m - 1, d);
      if (
        test.getFullYear() !== y ||
        test.getMonth() !== m - 1 ||
        test.getDate() !== d
      ) {
        setError(
          isRu
            ? "Такой даты не существует."
            : "Dieses Datum existiert nicht.",
        );
        return;
      }
      birthDate = `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
    }

    if (!cleanFirst || !cleanLast) {
      setError(
        isRu
          ? "Пожалуйста, укажи имя и фамилию."
          : "Bitte gib Vor- und Nachnamen ein.",
      );
      return;
    }

    if (!cleanEmail) {
      setError(
        isRu
          ? "Пожалуйста, введи E-Mail."
          : "Bitte gib deine E-Mail-Adresse ein.",
      );
      return;
    }

    if (password.length < 6) {
      setError(
        isRu
          ? "Пароль должен содержать минимум 6 символов."
          : "Das Passwort muss mindestens 6 Zeichen enthalten.",
      );
      return;
    }

    setLoading(true);

    const { data, error: signUpError } =
      await supabase.auth.signUp({
        email: cleanEmail,
        password,
        options: {
          data: {
            full_name: cleanName,
            first_name: cleanFirst,
            last_name: cleanLast,
            phone: cleanPhone,
            birth_date: birthDate,
            languages: langs,
          },
        },
      });

    if (signUpError) {
      setError(signUpError.message);
      setLoading(false);
      return;
    }

    if (data.user) {
      const next = new URLSearchParams(window.location.search).get("next");
      router.push(next && next.startsWith("/") && !next.startsWith("//") ? next : "/");
      router.refresh();
    }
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
                <UserRound
                  size={11}
                  strokeWidth={2.2}
                />
              </div>

              <span className="text-[11px] font-semibold tracking-[0.06em] text-[#6f6a5c]">
                {isRu
                  ? "НОВЫЙ АККАУНТ"
                  : "NEUES KONTO"}
              </span>
            </div>

            <h1 className="lp-rise text-[34px] font-bold leading-[1.04] tracking-[-0.045em] text-[#1b2431]" style={{ ["--d" as string]: "280ms" }}>
              {isRu
                ? "Создать аккаунт"
                : "Konto erstellen"}
            </h1>

            <p className="lp-rise mt-3 max-w-[370px] text-[16px] leading-6 text-[#6f6a5c]" style={{ ["--d" as string]: "400ms" }}>
              {isRu
                ? "Создай аккаунт, чтобы присоединиться к команде и работать вместе."
                : "Erstelle dein Konto, um deinem Team beizutreten und gemeinsam zu arbeiten."}
            </p>
          </div>

          {/* ─────────────────────────────
              FORM
          ───────────────────────────── */}

          <form
            onSubmit={handleRegister}
            className="lp-form lp-field mt-8 space-y-5"
          >

            <div>
              <label
                htmlFor="firstName"
                className="mb-2 block px-1 text-[14px] font-semibold text-[#3a3a35]"
              >
                {isRu ? "Имя" : "Vorname"}
              </label>

              <div className="relative">
                <UserRound
                  size={19}
                  strokeWidth={1.9}
                  className={`absolute left-5 top-1/2 -translate-y-1/2 transition ${
                    focusedField === "firstName"
                      ? "text-[#1b2431]"
                      : "text-[#b3ac9a]"
                  }`}
                />

                <input
                  id="firstName"
                  type="text"
                  value={firstName}
                  onChange={(event) => setFirstName(event.target.value)}
                  onFocus={() => setFocusedField("firstName")}
                  onBlur={() => setFocusedField(null)}
                  placeholder={isRu ? "Имя" : "Vorname"}
                  autoComplete="given-name"
                  autoCapitalize="words"
                  className={`h-[62px] w-full rounded-[18px] border bg-white pl-13 pr-5 text-[16px] text-[#1b2431] shadow-[0_2px_8px_rgba(27,36,49,0.03)] outline-none transition placeholder:text-[#b3ac9a] ${
                    focusedField === "firstName"
                      ? "border-[#1b2431] ring-4 ring-[#ffc93c]/40"
                      : "border-[#ddd5c0]"
                  }`}
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="lastName"
                className="mb-2 block px-1 text-[14px] font-semibold text-[#3a3a35]"
              >
                {isRu ? "Фамилия" : "Nachname"}
              </label>

              <div className="relative">
                <UserRound
                  size={19}
                  strokeWidth={1.9}
                  className={`absolute left-5 top-1/2 -translate-y-1/2 transition ${
                    focusedField === "lastName"
                      ? "text-[#1b2431]"
                      : "text-[#b3ac9a]"
                  }`}
                />

                <input
                  id="lastName"
                  type="text"
                  value={lastName}
                  onChange={(event) => setLastName(event.target.value)}
                  onFocus={() => setFocusedField("lastName")}
                  onBlur={() => setFocusedField(null)}
                  placeholder={isRu ? "Фамилия" : "Nachname"}
                  autoComplete="family-name"
                  autoCapitalize="words"
                  className={`h-[62px] w-full rounded-[18px] border bg-white pl-13 pr-5 text-[16px] text-[#1b2431] shadow-[0_2px_8px_rgba(27,36,49,0.03)] outline-none transition placeholder:text-[#b3ac9a] ${
                    focusedField === "lastName"
                      ? "border-[#1b2431] ring-4 ring-[#ffc93c]/40"
                      : "border-[#ddd5c0]"
                  }`}
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="phone"
                className="mb-2 block px-1 text-[14px] font-semibold text-[#3a3a35]"
              >
                {isRu ? "Телефон" : "Telefon"}
              </label>

              <div className="relative">
                <Phone
                  size={19}
                  strokeWidth={1.9}
                  className={`absolute left-5 top-1/2 -translate-y-1/2 transition ${
                    focusedField === "phone"
                      ? "text-[#1b2431]"
                      : "text-[#b3ac9a]"
                  }`}
                />

                <input
                  id="phone"
                  type="tel"
                  value={phone}
                  onChange={(event) => setPhone(event.target.value)}
                  onFocus={() => setFocusedField("phone")}
                  onBlur={() => setFocusedField(null)}
                  placeholder={"+49 …"}
                  autoComplete="tel"
                  
                  className={`h-[62px] w-full rounded-[18px] border bg-white pl-13 pr-5 text-[16px] text-[#1b2431] shadow-[0_2px_8px_rgba(27,36,49,0.03)] outline-none transition placeholder:text-[#b3ac9a] ${
                    focusedField === "phone"
                      ? "border-[#1b2431] ring-4 ring-[#ffc93c]/40"
                      : "border-[#ddd5c0]"
                  }`}
                />
              </div>
            </div>

            {/* Birth date */}
            <div>
              <label className="mb-2 block px-1 text-[14px] font-semibold text-[#3a3a35]">
                {isRu ? "Дата рождения" : "Geburtsdatum"}
              </label>

              <div className="grid grid-cols-[1fr_1.6fr_1.2fr] gap-2">
                <select
                  value={bDay}
                  onChange={(event) => setBDay(event.target.value)}
                  aria-label={isRu ? "День" : "Tag"}
                  className="h-[54px] w-full rounded-[16px] border border-[#ddd5c0] bg-white px-3 text-[16px] text-[#1b2431] outline-none focus:border-[#1b2431]"
                >
                  <option value="">{isRu ? "День" : "Tag"}</option>
                  {Array.from({ length: 31 }, (_, i) => i + 1).map((d) => (
                    <option key={d} value={d}>{d}</option>
                  ))}
                </select>

                <select
                  value={bMonth}
                  onChange={(event) => setBMonth(event.target.value)}
                  aria-label={isRu ? "Месяц" : "Monat"}
                  className="h-[54px] w-full rounded-[16px] border border-[#ddd5c0] bg-white px-3 text-[16px] text-[#1b2431] outline-none focus:border-[#1b2431]"
                >
                  <option value="">{isRu ? "Месяц" : "Monat"}</option>
                  {(isRu ? MONTHS_RU : MONTHS_DE).map((name, index) => (
                    <option key={name} value={index + 1}>{name}</option>
                  ))}
                </select>

                <select
                  value={bYear}
                  onChange={(event) => setBYear(event.target.value)}
                  aria-label={isRu ? "Год" : "Jahr"}
                  className="h-[54px] w-full rounded-[16px] border border-[#ddd5c0] bg-white px-3 text-[16px] text-[#1b2431] outline-none focus:border-[#1b2431]"
                >
                  <option value="">{isRu ? "Год" : "Jahr"}</option>
                  {Array.from(
                    { length: 80 },
                    (_, i) => new Date().getFullYear() - 12 - i,
                  ).map((y) => (
                    <option key={y} value={y}>{y}</option>
                  ))}
                </select>
              </div>
            </div>

            {/* Languages */}
            <div>
              <label className="mb-2 block px-1 text-[14px] font-semibold text-[#3a3a35]">
                {isRu ? "Языки" : "Sprachen"}
              </label>

              <div className="flex gap-2">
                {[
                  ["DE", "Deutsch"],
                  ["RU", "Русский"],
                ].map(([code, label]) => {
                  const on = langs.includes(code);
                  return (
                    <button
                      key={code}
                      type="button"
                      onClick={() =>
                        setLangs((current) =>
                          current.includes(code)
                            ? current.filter((item) => item !== code)
                            : [...current, code],
                        )
                      }
                      className={`flex h-[48px] flex-1 items-center justify-center gap-2 rounded-full border text-[15px] font-semibold transition ${
                        on
                          ? "border-[#1b2431] bg-[#1b2431] text-[#ffc93c]"
                          : "border-[#ddd5c0] bg-white text-[#3a3a35]"
                      }`}
                    >
                      {on && <Check size={16} strokeWidth={2.4} />}
                      {label}
                    </button>
                  );
                })}
              </div>
            </div>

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
                    setEmail(
                      event.target.value,
                    )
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

                {password.length > 0 && (
                  <span
                    className={`text-[12px] font-semibold ${passwordTextColor}`}
                  >
                    {passwordStrengthLabel}
                  </span>
                )}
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
                    setPassword(
                      event.target.value,
                    )
                  }
                  onFocus={() =>
                    setFocusedField("password")
                  }
                  onBlur={() =>
                    setFocusedField(null)
                  }
                  placeholder={
                    isRu
                      ? "Создай надёжный пароль"
                      : "Erstelle ein sicheres Passwort"
                  }
                  autoComplete="new-password"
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

              {/* Password strength */}
              {password.length > 0 && (
                <div className="mt-3 rounded-[18px] border border-[#e2e5e8] bg-white px-4 py-3.5 shadow-[0_2px_8px_rgba(27,36,49,0.025)]">

                  {/* Strength header */}
                  <div className="flex items-center justify-between">
                    <span className="text-[12px] font-medium text-[#8f897a]">
                      {isRu
                        ? "Надёжность пароля"
                        : "Passwortstärke"}
                    </span>

                    <span
                      className={`text-[12px] font-semibold ${passwordTextColor}`}
                    >
                      {passwordStrengthLabel}
                    </span>
                  </div>

                  {/* Strength bars */}
                  <div className="mt-2.5 flex gap-1.5">
                    {[1, 2, 3, 4].map(
                      (bar) => (
                        <div
                          key={bar}
                          className={`h-1.5 flex-1 overflow-hidden rounded-full ${
                            bar <= passwordScore
                              ? passwordStrengthColor
                              : "bg-[#e6e8ea]"
                          } transition-all duration-300`}
                        />
                      ),
                    )}
                  </div>

                  {/* Requirements */}
                  <div className="mt-3 grid grid-cols-2 gap-x-3 gap-y-2">
                    <PasswordRequirement
                      active={
                        passwordChecks.length
                      }
                      text={
                        isRu
                          ? "8+ символов"
                          : "8+ Zeichen"
                      }
                    />

                    <PasswordRequirement
                      active={
                        passwordChecks.letter
                      }
                      text={
                        isRu
                          ? "Буквы"
                          : "Buchstaben"
                      }
                    />

                    <PasswordRequirement
                      active={
                        passwordChecks.number
                      }
                      text={
                        isRu
                          ? "Цифра"
                          : "Zahl"
                      }
                    />

                    <PasswordRequirement
                      active={
                        passwordChecks.special
                      }
                      text={
                        isRu
                          ? "Спецсимвол"
                          : "Sonderzeichen"
                      }
                    />
                  </div>
                </div>
              )}
            </div>

            {/* Name explanation */}
            <div className="flex gap-3 rounded-[17px] border border-[#e3e6e8] bg-white px-4 py-3.5 text-[13px] leading-5 text-[#6f6a5c]">
              <Info
                size={17}
                strokeWidth={1.8}
                className="mt-0.5 shrink-0"
              />

              <span>
                {isRu
                  ? "Укажи своё полное имя и фамилию. Например: Иван Иванов."
                  : "Bitte gib deinen vollständigen Vor- und Nachnamen ein. Zum Beispiel: Max Mustermann."}
              </span>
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
                      ? "Создаём аккаунт..."
                      : "Konto wird erstellt..."}
                  </span>
                </>
              ) : (
                <>
                  <span>
                    {isRu
                      ? "Создать аккаунт"
                      : "Konto erstellen"}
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
              SECURITY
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
              LOGIN
          ───────────────────────────── */}

          <div className="lp-rise mt-7 rounded-[20px] border-2 border-[#ffc93c]/60 bg-white px-5 py-4 shadow-[0_3px_14px_rgba(27,36,49,0.04)]"
            style={{ ["--d" as string]: "1650ms" }}>
            <div className="flex items-center justify-between gap-4">
              <div className="min-w-0">
                <p className="text-[13px] font-medium text-[#8f897a]">
                  {isRu
                    ? "Уже есть аккаунт?"
                    : "Bereits registriert?"}
                </p>

                <p className="mt-0.5 text-[14px] font-semibold text-[#1b2431]">
                  {isRu
                    ? "Войди в TLight"
                    : "Melde dich bei TLight an"}
                </p>
              </div>

              <button
                type="button"
                onClick={() =>
                  router.push("/login")
                }
                className="flex h-10 shrink-0 items-center gap-2 rounded-full bg-[#fff4d1] px-4 text-[13px] font-semibold text-[#1b2431] transition"
              >
                {isRu
                  ? "Войти"
                  : "Anmelden"}

                <ArrowRight
                  size={15}
                  strokeWidth={2.2}
                />
              </button>
            </div>
          </div>

          {/* Small benefits */}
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
                    ? "Быстрый доступ"
                    : "Schneller Zugang"}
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
                    ? "Безопасно"
                    : "Sicher"}
                </span>
              </div>
            </div>
          </div>

        </div>
      </div>
    </main>
  );
}

/* ─────────────────────────────
   PASSWORD REQUIREMENT
───────────────────────────── */

function PasswordRequirement({
  active,
  text,
}: {
  active: boolean;
  text: string;
}) {
  return (
    <div
      className={`flex items-center gap-2 text-[11px] transition ${
        active
          ? "font-semibold text-[#526d5b]"
          : "text-[#9aa2ab]"
      }`}
    >
      <span
        className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-full transition ${
          active
            ? "bg-[#526d5b] text-white"
            : "bg-[#eceeef] text-transparent"
        }`}
      >
        <Check
          size={10}
          strokeWidth={3}
        />
      </span>

      <span>{text}</span>
    </div>
  );
}