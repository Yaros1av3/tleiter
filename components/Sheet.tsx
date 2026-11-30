"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";

/*
 * Нижняя шторка с мягкой пружиной.
 * Закрывается: свайпом вниз (за верхнюю полоску), касанием фона, Esc.
 *
 *   <Sheet open={open} onClose={() => setOpen(false)}> ... </Sheet>
 */
export default function Sheet({
  open,
  onClose,
  children,
  maxWidth = 760,
}: {
  open: boolean;
  onClose: () => void;
  children: ReactNode;
  maxWidth?: number;
}) {
  const [mounted, setMounted] = useState(false);
  const [dragY, setDragY] = useState(0);
  const [closing, setClosing] = useState(false);
  const startY = useRef<number | null>(null);
  const startT = useRef(0);

  useEffect(() => setMounted(true), []);

  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close();
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", onKey);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  function close() {
    setClosing(true);
    setTimeout(() => {
      setClosing(false);
      setDragY(0);
      onClose();
    }, 230);
  }

  function down(e: React.PointerEvent) {
    startY.current = e.clientY;
    startT.current = Date.now();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  }
  function move(e: React.PointerEvent) {
    if (startY.current === null) return;
    setDragY(Math.max(0, e.clientY - startY.current));
  }
  function up() {
    if (startY.current === null) return;
    const dt = Math.max(1, Date.now() - startT.current);
    const fast = dragY / dt > 0.6;
    startY.current = null;
    if (dragY > 110 || (fast && dragY > 30)) close();
    else setDragY(0);
  }

  if (!mounted || !open) return null;

  const dragging = startY.current !== null;

  return createPortal(
    <div
      className="sheet-backdrop fixed inset-0 z-[120] bg-[#1b2431]/40 backdrop-blur-sm"
      style={{ opacity: closing ? 0 : 1 - Math.min(dragY / 500, 0.6), transition: closing ? "opacity 230ms" : undefined }}
      onClick={close}
    >
      <div
        className="sheet-panel absolute bottom-0 left-0 right-0 mx-auto max-h-[90vh] w-full overflow-y-auto overscroll-contain rounded-t-[28px] bg-white pb-8 shadow-2xl sm:bottom-4 sm:rounded-[28px]"
        style={{
          maxWidth,
          transform: closing ? "translateY(105%)" : dragY ? `translateY(${dragY}px)` : undefined,
          transition: closing ? "transform 230ms ease-in" : dragging ? "none" : "transform 320ms var(--ease-spring)",
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* зона для свайпа */}
        <div
          className="sticky top-0 z-10 flex cursor-grab touch-none justify-center bg-white pb-2 pt-3 active:cursor-grabbing"
          onPointerDown={down}
          onPointerMove={move}
          onPointerUp={up}
          onPointerCancel={up}
          aria-hidden="true"
        >
          <div className="h-1.5 w-11 rounded-full bg-[#e0dac6]" />
        </div>
        <div className="px-5">{children}</div>
      </div>
    </div>,
    document.body,
  );
}