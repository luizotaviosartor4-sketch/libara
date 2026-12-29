"use client";

import { useRef } from "react";
import { prefersCalm } from "./use-slide";

/**
 * Fecha arrastando com o dedo: "y" para baixo (janelas), "x" para a esquerda (menu). Solto antes da
 * metade do caminho, volta ao lugar. A área arrastada precisa de touch-action que libere o eixo.
 */
export function useDragClose(target: React.RefObject<HTMLElement | null>, axis: "x" | "y", close: () => void) {
  const drag = useRef<{ x: number; y: number; at: number; on: boolean; by: number } | null>(null);
  const swallow = useRef(false);
  const place = (by: number) => (axis === "y" ? `translateY(${by}px)` : `translateX(${-by}px)`);
  const back = (from: number) => {
    const el = target.current;
    if (!el) return;
    el.style.transform = "";
    if (from > 0 && !prefersCalm()) el.animate([{ transform: place(from) }, { transform: "none" }], { duration: 260, easing: "cubic-bezier(0.2, 0.9, 0.25, 1)" });
  };
  const end = (cancelled: boolean) => {
    const d = drag.current, el = target.current;
    drag.current = null;
    if (!d?.on || !el) return;
    // O toque que termina um arrasto não conta como clique.
    swallow.current = true;
    setTimeout(() => { swallow.current = false; }, 80);
    const size = axis === "y" ? el.offsetHeight : el.offsetWidth;
    const fast = d.by / Math.max(1, performance.now() - d.at) > 0.6;
    if (cancelled || (d.by < size * 0.35 && !(fast && d.by > 30))) return back(d.by);
    if (prefersCalm()) { el.style.transform = ""; return close(); }
    const out = el.animate([{ transform: place(d.by) }, { transform: place(size) }], { duration: 160, easing: "ease-in", fill: "forwards" });
    out.onfinish = () => { close(); el.style.transform = ""; setTimeout(() => out.cancel(), 60); };
  };
  return {
    onPointerDown: (e: React.PointerEvent) => { if (e.pointerType === "touch" && e.isPrimary) drag.current = { x: e.clientX, y: e.clientY, at: performance.now(), on: false, by: 0 }; },
    onPointerMove: (e: React.PointerEvent) => {
      const d = drag.current;
      if (!d) return;
      const main = axis === "y" ? e.clientY - d.y : d.x - e.clientX;
      const other = axis === "y" ? Math.abs(e.clientX - d.x) : Math.abs(e.clientY - d.y);
      if (!d.on) {
        if (other > 10 && other > main) { drag.current = null; return; }
        if (main < 8) return;
        d.on = true;
        // Daqui em diante é arrasto: o que está embaixo do dedo não recebe o toque.
        (e.currentTarget as Element).setPointerCapture(e.pointerId);
      }
      d.by = Math.max(0, main);
      if (target.current) target.current.style.transform = place(d.by);
    },
    onPointerUp: () => end(false),
    onPointerCancel: () => end(true),
    onClickCapture: (e: React.MouseEvent) => { if (swallow.current) { swallow.current = false; e.preventDefault(); e.stopPropagation(); } },
  };
}
