"use client";

import { useEffect, useId, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Search } from "lucide-react";
import { cn } from "@/lib/utils/format";

type Suggestion =
  | { kind: "product"; label: string; sub: string; href: string; image: string | null }
  | { kind: "category" | "brand"; label: string; href: string };

/** Busca com sugestões (produtos, categorias e marcas) enquanto digita. */
export function SearchBox({ initial = "", className }: { initial?: string; className?: string }) {
  const router = useRouter();
  const listId = useId();
  const [q, setQ] = useState(initial);
  const [items, setItems] = useState<Suggestion[]>([]);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const boxRef = useRef<HTMLDivElement>(null);

  useEffect(() => setQ(initial), [initial]);

  useEffect(() => {
    const term = q.trim();
    if (term.length < 2) {
      setItems([]);
      return;
    }
    const ctrl = new AbortController();
    const t = setTimeout(async () => {
      try {
        const res = await fetch(`/api/busca?q=${encodeURIComponent(term)}`, { signal: ctrl.signal });
        if (res.ok) {
          const data = (await res.json()) as { suggestions: Suggestion[] };
          setItems(data.suggestions);
          setActive(-1);
        }
      } catch {
        /* requisição cancelada ao digitar */
      }
    }, 180);
    return () => {
      clearTimeout(t);
      ctrl.abort();
    };
  }, [q]);

  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (!boxRef.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onClick);
    return () => document.removeEventListener("mousedown", onClick);
  }, []);

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setOpen(false);
    const chosen = active >= 0 ? items[active] : undefined;
    if (chosen) router.push(chosen.href);
    else router.push(q.trim() ? `/produtos?q=${encodeURIComponent(q.trim())}` : "/produtos");
  }

  function onKey(e: React.KeyboardEvent) {
    if (!items.length) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setOpen(true);
      setActive((a) => (a + 1) % items.length);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((a) => (a <= 0 ? items.length - 1 : a - 1));
    } else if (e.key === "Escape") {
      setOpen(false);
    }
  }

  const show = open && items.length > 0;
  return (
    <div ref={boxRef} className={cn("relative", className)}>
      <form role="search" onSubmit={submit}>
        <label htmlFor={`${listId}-input`} className="sr-only">Buscar produtos</label>
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-400" />
        <input
          id={`${listId}-input`}
          type="search"
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onKeyDown={onKey}
          placeholder="Buscar por produto, marca ou SKU"
          autoComplete="off"
          role="combobox"
          aria-expanded={show}
          aria-controls={listId}
          aria-activedescendant={active >= 0 ? `${listId}-${active}` : undefined}
          className="h-10 w-full rounded-lg border border-neutral-300 bg-neutral-50 pl-9 pr-3 text-sm placeholder:text-neutral-400 focus:border-accent-500 focus:bg-white focus:outline-none focus:ring-4 focus:ring-accent-500/15"
        />
      </form>
      {show && (
        <ul id={listId} role="listbox" className="absolute inset-x-0 top-full z-40 mt-1 max-h-[70vh] overflow-auto rounded-lg border border-neutral-200 bg-white py-1 shadow-lg">
          {items.map((s, i) => (
            <li
              key={`${s.kind}-${s.href}`}
              id={`${listId}-${i}`}
              role="option"
              aria-selected={i === active}
              onMouseDown={(e) => {
                e.preventDefault();
                setOpen(false);
                router.push(s.href);
              }}
              onMouseEnter={() => setActive(i)}
              className={cn("flex cursor-pointer items-center gap-3 px-3 py-2 text-sm", i === active && "bg-neutral-100")}
            >
              {s.kind === "product" ? (
                <>
                  {s.image ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={s.image} alt="" className="h-9 w-9 shrink-0 rounded border border-neutral-100 object-contain" />
                  ) : (
                    <span className="h-9 w-9 shrink-0 rounded bg-neutral-100" />
                  )}
                  <span className="min-w-0">
                    <span className="block truncate text-neutral-900">{s.label}</span>
                    <span className="block truncate text-xs text-neutral-500">{s.sub}</span>
                  </span>
                </>
              ) : (
                <span className="text-neutral-700">
                  <span className="mr-2 rounded bg-neutral-100 px-1.5 py-0.5 text-[10px] uppercase tracking-wide text-neutral-500">
                    {s.kind === "category" ? "Categoria" : "Marca"}
                  </span>
                  {s.label}
                </span>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
