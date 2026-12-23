"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";

/**
 * Barra no topo enquanto a próxima tela carrega: o toque tem resposta imediata.
 * Preferida ao loading.tsx porque o React mantém a tela provisória por ~300 ms,
 * mais do que a maioria das telas leva para chegar.
 */
export function NavigationProgress() {
  const current = `${usePathname()}?${useSearchParams()}`;
  const [pending, setPending] = useState(false);

  useEffect(() => { setPending(false); }, [current]);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    // Fase de captura: o <Link> cancela o clique padrão antes de ele chegar ao documento.
    function onClick(e: MouseEvent) {
      if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const link = (e.target as Element).closest?.("a[href]") as HTMLAnchorElement | null;
      if (!link || link.target === "_blank" || link.origin !== location.origin) return;
      if (link.pathname === location.pathname && link.search === location.search) return;
      setPending(true);
      clearTimeout(timer);
      // Se a navegação falhar (sem conexão, por exemplo), a barra não fica para sempre.
      timer = setTimeout(() => setPending(false), 15_000);
    }
    document.addEventListener("click", onClick, true);
    return () => { clearTimeout(timer); document.removeEventListener("click", onClick, true); };
  }, []);

  return (
    <div role="status" className="pointer-events-none fixed inset-x-0 top-0 z-50 h-1 overflow-hidden">
      {pending && <><span className="sr-only">Carregando…</span><div aria-hidden className="animate-progress h-full origin-left bg-accent-500" /></>}
    </div>
  );
}
