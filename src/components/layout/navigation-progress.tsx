"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { LogoMark } from "@/components/ui";
import { cn } from "@/lib/utils/format";

/**
 * Barra no topo enquanto a próxima tela carrega: o toque tem resposta imediata.
 * Se a internet estiver lenta, a marca animada aparece no centro.
 * Preferida ao loading.tsx porque o React mantém a tela provisória por ~300 ms,
 * mais do que a maioria das telas leva para chegar.
 */
export function NavigationProgress({ full }: { /** Tela sem o menu lateral. */ full?: boolean }) {
  const path = usePathname();
  const current = `${path}?${useSearchParams()}`;
  const [pending, setPending] = useState(false);
  const shown = useRef(path);
  const back = useRef(false);

  // Depois de salvar um formulário, o Next abre a próxima tela na mesma altura da anterior.
  // Tela nova começa no topo; ao voltar, o navegador recupera a posição.
  useEffect(() => {
    if (shown.current !== path && !back.current && !location.hash) window.scrollTo({ top: 0, behavior: "instant" });
    shown.current = path;
    back.current = false;
    setPending(false);
  }, [current, path]);
  useEffect(() => {
    const onBack = () => { back.current = true; };
    window.addEventListener("popstate", onBack);
    return () => window.removeEventListener("popstate", onBack);
  }, []);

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
    // "fixed": não ocupa uma coluna da grade do painel.
    <div role="status" className="fixed">
      {pending && (
        <>
          <span className="sr-only">Carregando…</span>
          <div aria-hidden className="pointer-events-none fixed inset-x-0 top-0 z-50 h-1 overflow-hidden">
            <div className="animate-progress h-full origin-left bg-accent-500" />
          </div>
          <div aria-hidden className={cn("animate-late-in pointer-events-none fixed inset-0 z-40 grid place-items-center bg-neutral-50/60", !full && "lg:left-[272px]")}>
            <span className="brand-surface grid h-20 w-20 place-items-center rounded-3xl shadow-xl">
              <LogoMark className="h-9" />
            </span>
          </div>
        </>
      )}
    </div>
  );
}
