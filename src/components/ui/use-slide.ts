"use client";

import { useLayoutEffect, useRef } from "react";

export const prefersCalm = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * Desliza os itens marcados com data-slide="id" da posição antiga para a nova. Chame a função
 * devolvida logo antes da mudança; "trigger" é o estado que muda a lista.
 */
export function useSlide(root: React.RefObject<HTMLElement | null>, trigger: readonly unknown[]) {
  const before = useRef<Map<string, DOMRect> | null>(null);
  const items = () => [...(root.current?.querySelectorAll<HTMLElement>("[data-slide]") ?? [])];
  useLayoutEffect(() => {
    const old = before.current;
    if (!old || !trigger.length) return;
    before.current = null;
    for (const el of items()) {
      const from = old.get(el.dataset.slide!);
      const to = el.getBoundingClientRect();
      if (!from?.width || !to.width) continue; // estava ou ficou escondido
      const [x, y] = [from.left - to.left, from.top - to.top];
      if (x || y) el.animate([{ transform: `translate(${x}px, ${y}px)` }, { transform: "none" }], { duration: 420, easing: "cubic-bezier(0.2, 0.9, 0.25, 1)" });
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps -- "items" só lê a referência
  }, [trigger, root]);
  return () => {
    if (!prefersCalm()) before.current = new Map(items().map((el) => [el.dataset.slide!, el.getBoundingClientRect()]));
  };
}
