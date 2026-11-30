"use client";

/*
 * Общий слой интерфейса: красивые уведомления и окно подтверждения
 * вместо стандартных окон браузера.
 *
 *   import { toast, confirmDialog } from "@/lib/ui";
 *   toast("Сохранено");
 *   toast("Не получилось", "error");
 *   if (!(await confirmDialog("Удалить?", { danger: true }))) return;
 */

export type ToastKind = "success" | "error" | "info";
export type ToastItem = { id: number; text: string; kind: ToastKind; leaving?: boolean };
export type ConfirmState = {
  text: string;
  confirmText: string;
  cancelText: string;
  danger: boolean;
  resolve: (v: boolean) => void;
} | null;

type State = { toasts: ToastItem[]; confirm: ConfirmState };

let state: State = { toasts: [], confirm: null };
let nextId = 1;
const listeners = new Set<() => void>();

function emit(next: Partial<State>) {
  state = { ...state, ...next };
  listeners.forEach((l) => l());
}

export function subscribe(l: () => void) {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
}
export const getState = () => state;
export const getServerState = (): State => ({ toasts: [], confirm: null });

function lang(): "ru" | "de" {
  try {
    return window.localStorage.getItem("tlite-language") === "ru" ? "ru" : "de";
  } catch {
    return "de";
  }
}

export function toast(text: string, kind: ToastKind = "success") {
  const id = nextId++;
  emit({ toasts: [...state.toasts.slice(-2), { id, text, kind }] });
  setTimeout(() => emit({ toasts: state.toasts.map((t) => (t.id === id ? { ...t, leaving: true } : t)) }), 2500);
  setTimeout(() => emit({ toasts: state.toasts.filter((t) => t.id !== id) }), 2780);
}

export function confirmDialog(
  text: string,
  opts: { confirmText?: string; cancelText?: string; danger?: boolean } = {},
): Promise<boolean> {
  const ru = lang() === "ru";
  return new Promise((resolve) => {
    emit({
      confirm: {
        text,
        confirmText: opts.confirmText ?? (ru ? "Да" : "Ja"),
        cancelText: opts.cancelText ?? (ru ? "Отмена" : "Abbrechen"),
        danger: opts.danger ?? false,
        resolve: (v) => {
          emit({ confirm: null });
          resolve(v);
        },
      },
    });
  });
}