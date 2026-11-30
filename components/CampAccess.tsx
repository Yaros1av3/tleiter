"use client";

import { useCallback, useEffect, useState } from "react";
import { Check, Copy, Link2, Loader2, UserX } from "lucide-react";

import { supabase } from "@/lib/supabase";
import { confirmDialog, toast } from "@/lib/ui";

type Guest = { user_id: string; name: string; created_at: string };

async function api(method: "GET" | "POST", query: string, body?: unknown) {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token ?? "";
  const r = await fetch(`/api/camps/invites${query}`, {
    method,
    headers: { Authorization: `Bearer ${token}`, ...(body ? { "Content-Type": "application/json" } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!r.ok) throw new Error("api");
  return r.json();
}

export default function CampAccess({ campId, isRu }: { campId: number; isRu: boolean }) {
  const t = (ru: string, de: string) => (isRu ? ru : de);
  const [code, setCode] = useState("");
  const [active, setActive] = useState(true);
  const [guests, setGuests] = useState<Guest[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    try {
      const d = await api("GET", `?camp_id=${campId}`);
      setCode(d.code);
      setActive(d.active);
      setGuests(d.guests);
      setError("");
    } catch {
      setError(t("Не удалось загрузить. Выполнен ли camp-guests.sql?", "Laden fehlgeschlagen. Wurde camp-guests.sql ausgeführt?"));
    }
    setLoading(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [campId]);

  useEffect(() => {
    load();
  }, [load]);

  const link = `${typeof window !== "undefined" ? window.location.origin : ""}/camp-join?code=${code}`;

  async function copy() {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
      toast(t("Ссылка скопирована", "Link kopiert"));
    } catch {
      window.prompt(t("Скопируйте ссылку", "Link kopieren"), link);
    }
  }

  async function setLinkActive(next: boolean) {
    if (!next && !(await confirmDialog(t("Закрыть ссылку? Новые люди не смогут по ней войти. Те, кто уже вошёл, останутся.", "Link schließen? Neue Personen können sich nicht mehr anmelden. Wer schon drin ist, bleibt."), { danger: false }))) return;
    setBusy(true);
    try {
      await api("POST", "", { action: "set_active", camp_id: campId, active: next });
      await load();
      toast(next ? t("Ссылка снова открыта", "Link wieder geöffnet") : t("Ссылка закрыта", "Link geschlossen"), next ? "success" : "info");
    } catch {
      setError(t("Не удалось изменить ссылку.", "Link konnte nicht geändert werden."));
    }
    setBusy(false);
  }

  async function removeGuest(g: Guest) {
    if (!(await confirmDialog(t(`Закрыть доступ для ${g.name}?`, `Zugang für ${g.name} entfernen?`), { danger: true }))) return;
    await api("POST", "", { action: "remove_guest", camp_id: campId, user_id: g.user_id });
    toast(t("Доступ закрыт", "Zugang entfernt"), "info");
    load();
  }

  return (
    <div className="mt-4 space-y-4">
      <div className="rounded-[22px] bg-white p-4 ring-1 ring-[#ece6d3]">
        <h3 className="text-[16px] font-extrabold">{t("Доступ для помощников", "Zugang für Helfer")}</h3>
        <p className="mt-1 text-[13px] leading-snug text-[#8a8678]">
          {t(
            "Отправьте эту ссылку тем, кто служит только в лагере. Они создадут аккаунт и увидят только этот лагерь, остальное в TLight для них закрыто.",
            "Sende diesen Link an alle, die nur im Camp mitarbeiten. Sie erstellen ein Konto und sehen nur dieses Camp.",
          )}
        </p>

        {loading ? (
          <div className="flex justify-center py-5">
            <Loader2 className="animate-spin text-[#8a8678]" />
          </div>
        ) : (
          <>
            <div className={`mt-3 flex items-center gap-2 rounded-[14px] bg-[#faf8f3] p-2.5 ring-1 ring-[#ece6d3] ${active ? "" : "opacity-55"}`}>
              <Link2 size={16} className="shrink-0 text-[#9a6b00]" />
              <p className="min-w-0 flex-1 truncate text-[12.5px] text-[#5b5a50]">{link}</p>
              {active && (
                <button type="button" onClick={copy} className="flex h-9 shrink-0 items-center gap-1 rounded-full bg-[#ffc93c] px-3 text-[12px] font-bold text-[#1b2431]">
                  {copied ? <Check size={14} /> : <Copy size={14} />}
                  {copied ? t("Готово", "Kopiert") : t("Копировать", "Kopieren")}
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={() => setLinkActive(!active)}
              disabled={busy}
              className={`mt-3 flex h-11 w-full items-center justify-center rounded-full text-[14px] font-bold disabled:opacity-60 ${
                active ? "bg-[#f6f3e8] text-[#5b5a50]" : "bg-[#1b2431] text-[#ffc93c]"
              }`}
            >
              {busy ? <Loader2 size={16} className="animate-spin" /> : active ? t("Закрыть ссылку", "Link schließen") : t("Открыть ссылку снова", "Link wieder öffnen")}
            </button>
            {!active && (
              <p className="mt-2 text-center text-[12px] font-semibold text-[#9a6b00]">
                {t("Ссылка закрыта: по ней сейчас никто не войдёт.", "Link ist geschlossen: niemand kann sich damit anmelden.")}
              </p>
            )}
          </>
        )}
        {error && <p className="mt-2 text-[13px] font-semibold text-red-600">{error}</p>}
      </div>

      {!loading && (
        <div className="rounded-[22px] bg-white p-4 ring-1 ring-[#ece6d3]">
          <h3 className="text-[15px] font-extrabold">{t("Кто уже вошёл", "Wer hat bereits Zugang")}</h3>
          {guests.length === 0 ? (
            <p className="mt-1 text-[13px] text-[#8a8678]">{t("Пока никого.", "Noch niemand.")}</p>
          ) : (
            <ul className="mt-2 divide-y divide-[#f1eee4]">
              {guests.map((g) => (
                <li key={g.user_id} className="flex items-center gap-2 py-2.5">
                  <span className="min-w-0 flex-1 truncate text-[14px] font-semibold">{g.name}</span>
                  <button type="button" onClick={() => removeGuest(g)} className="flex h-8 items-center gap-1 rounded-full bg-[#f6f3e8] px-3 text-[12px] font-bold text-[#8a8678]">
                    <UserX size={13} />
                    {t("Закрыть доступ", "Entfernen")}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}