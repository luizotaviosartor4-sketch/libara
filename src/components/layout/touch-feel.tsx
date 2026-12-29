"use client";

import { useEffect } from "react";
import { buzz } from "@/components/ui/buzz";
import { prefersCalm } from "@/components/ui/use-slide";

const PRESSABLE = "button, summary, a[href], label:has(input[type=radio], input[type=checkbox])";

/**
 * Resposta ao toque em todo o app. Num toque rápido o navegador do celular quase não mostra o estado
 * "apertado": aqui o item afunda e volta, e os botões dão uma vibração curta.
 */
export function TouchFeel() {
  useEffect(() => {
    let touch = false;
    const down = (e: PointerEvent) => { touch = e.pointerType === "touch"; };
    const click = (e: MouseEvent) => {
      if (!touch) return;
      const el = (e.target as Element | null)?.closest?.<HTMLElement>(PRESSABLE);
      if (!el || el.matches(":disabled")) return;
      if (!el.matches("a") || el.closest("nav")) buzz();
      // Link no meio de um texto não afunda.
      if (prefersCalm() || getComputedStyle(el).display === "inline") return;
      const from = el.offsetWidth > 220 ? 0.98 : 0.94;
      el.animate([{ scale: String(from) }, { scale: "1" }], { duration: 260, easing: "cubic-bezier(0.2, 1.4, 0.4, 1)" });
    };
    document.addEventListener("pointerdown", down, { capture: true, passive: true });
    document.addEventListener("click", click, { capture: true, passive: true });
    return () => { document.removeEventListener("pointerdown", down, true); document.removeEventListener("click", click, true); };
  }, []);
  return null;
}
