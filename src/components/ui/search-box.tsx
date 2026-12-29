"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { History, Search, X } from "lucide-react";

/**
 * Busca enquanto a pessoa digita (campo claro sobre a faixa escura da marca). "params" são os
 * demais filtros da tela, mantidos no endereço. Sem JavaScript, funciona como formulário comum.
 */
export function SearchBox({ path, params, q, label, placeholder, recent }: {
  path: string; params: Record<string, string>; q: string; label: string; placeholder: string; /** guarda as últimas buscas neste aparelho, com este nome */ recent?: string;
}) {
  const router = useRouter();
  const [value, setValue] = useState(q);
  const [pending, start] = useTransition();
  const sent = useRef(q);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  const [past, setPast] = useState<string[]>([]);
  const [focused, setFocused] = useState(false);
  const store = `libara:buscas:${recent}`;
  const read = (): string[] => { try { const v = JSON.parse(localStorage.getItem(store) ?? "[]"); return Array.isArray(v) ? v.filter((x) => typeof x === "string").slice(0, 6) : []; } catch { return []; } };
  function remember(text: string) {
    const t = text.trim();
    if (!recent || t.length < 2) return;
    try { localStorage.setItem(store, JSON.stringify([t, ...read().filter((x) => x.toLowerCase() !== t.toLowerCase())].slice(0, 6))); } catch { /* aparelho sem espaço ou bloqueado */ }
  }

  // A busca mudou por fora (ex.: "Limpar busca", botão voltar): acompanha.
  useEffect(() => { if (q !== sent.current) { sent.current = q; setValue(q); } }, [q]);
  // Trocar um filtro cancela a busca que ainda não saiu.
  const filters = new URLSearchParams(params).toString();
  useEffect(() => () => clearTimeout(timer.current), [filters]);

  function go(text: string, wait: number) {
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      const next = text.trim().slice(0, 80);
      if (next === sent.current) return;
      sent.current = next;
      start(() => router.replace(`${path}?${new URLSearchParams({ ...params, ...(next && { q: next }) })}`, { scroll: false }));
    }, wait);
  }

  return (
    <div onFocus={() => { if (recent) { setPast(read()); setFocused(true); } }} onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) { setFocused(false); remember(value); } }}>
    <form role="search" onSubmit={(e) => { e.preventDefault(); go(value, 0); if (recent) { remember(value); (document.activeElement as HTMLElement | null)?.blur(); } }}
      className="group relative rounded-2xl bg-white/10 ring-1 ring-inset ring-white/15 transition focus-within:bg-white/15 focus-within:ring-2 focus-within:ring-accent-500">
      {Object.entries(params).map(([name, v]) => <input key={name} type="hidden" name={name} value={v} />)}
      <span aria-hidden className="pointer-events-none absolute inset-y-0 left-4 grid place-items-center text-navy-200">
        {pending
          ? <span className="block h-4 w-4 animate-spin rounded-[22%] bg-accent-500" />
          : <Search className="h-5 w-5 transition-transform duration-300 group-focus-within:-rotate-12 group-focus-within:scale-110 group-focus-within:text-accent-500" />}
      </span>
      <input name="q" value={value} aria-label={label} placeholder={placeholder} autoComplete="off" enterKeyHint="search" maxLength={80}
        onChange={(e) => { setValue(e.target.value); go(e.target.value, 350); }}
        className="h-12 w-full bg-transparent pl-12 pr-12 text-base text-white outline-none placeholder:text-navy-300 sm:text-sm" />
      {value && (
        <button type="button" aria-label="Limpar" onClick={() => { setValue(""); go("", 0); }}
          className="animate-pop absolute inset-y-0 right-1.5 my-auto grid h-10 w-10 place-items-center rounded-xl text-navy-100 hover:bg-white/10">
          <X aria-hidden className="h-4 w-4" />
        </button>
      )}
      <span role="status" className="sr-only">{pending ? "Buscando…" : ""}</span>
    </form>
    {focused && !value && past.length > 0 && (
      <div className="animate-enter mt-3 flex flex-wrap items-center gap-2">
        {past.map((t) => <button key={t} type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => { setValue(t); go(t, 0); setFocused(false); }} className="flex min-h-10 max-w-full items-center gap-1.5 rounded-full bg-white/10 px-3.5 text-sm text-white ring-1 ring-inset ring-white/15 transition active:scale-95"><History aria-hidden className="h-3.5 w-3.5 shrink-0 text-accent-500" /><span className="truncate">{t}</span></button>)}
        <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => { try { localStorage.removeItem(store); } catch { /* sem acesso */ } setPast([]); }} className="min-h-10 px-2 text-sm text-navy-200 underline underline-offset-2">Limpar buscas</button>
      </div>
    )}
    </div>
  );
}
