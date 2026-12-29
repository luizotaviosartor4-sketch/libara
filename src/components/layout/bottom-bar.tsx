"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import {
  Building2, CircleCheck, Factory, Filter, Handshake, Home, Menu, MessageCircle, Package, Plus, ShoppingCart, Target, Users, Warehouse, type LucideIcon,
} from "lucide-react";
import { Sheet } from "@/components/ui/sheet";
import type { VisibleNavItem } from "@/lib/auth/permissions";
import { cn } from "@/lib/utils/format";
import { isActive } from "./admin-nav";

/** Atalhos da barra, em ordem de preferência: aparecem os primeiros que a pessoa pode abrir. */
const SHORTCUTS: [string, string, LucideIcon][] = [
  ["/admin/aquisicao", "Leads", Target], ["/admin/whatsapp", "WhatsApp", MessageCircle], ["/admin/funil", "Funil", Filter], ["/admin/pedidos", "Pedidos", ShoppingCart], ["/admin/clientes", "Clientes", Building2],
  ["/admin/estoque", "Estoque", Warehouse], ["/admin/produtos", "Produtos", Package], ["/admin/equipe", "Tarefas", Users],
];
const CREATE_ICON: Record<string, LucideIcon> = { lead: Target, proposal: Handshake, order: ShoppingCart, product: Package, supplier: Factory, task: CircleCheck };

export type CreateItem = { id: string; label: string; note: string; href: string };

/** Barra de baixo do celular: início, os módulos mais usados, criar e o menu completo. */
export function BottomBar({ items, create, onMenu }: { items: VisibleNavItem[]; create: CreateItem[]; onMenu: () => void }) {
  const pathname = usePathname();
  const [creating, setCreating] = useState(false);
  const open = new Set(items.filter((i) => i.available).map((i) => i.href));
  const [first, ...rest] = SHORTCUTS.filter(([href]) => open.has(href)).slice(0, create.length ? 2 : 3);
  const tab = ([href, label, Icon]: [string, string, LucideIcon]) => {
    const on = isActive(href, pathname);
    return (
      <Link key={href} href={href} aria-current={on ? "page" : undefined} className={cn(item, on ? "text-white" : "text-navy-300")}>
        <span aria-hidden className={cn("absolute top-1 h-1 w-1 rounded-[30%] bg-accent-500 transition duration-300 ease-spring", on ? "scale-150 rotate-45" : "scale-0")} />
        <Icon aria-hidden className={cn("h-[1.375rem] w-[1.375rem] transition duration-300", on && "text-accent-500")} />{label}
      </Link>
    );
  };
  return (
    <>
      <nav aria-label="Atalhos" className="fixed inset-x-3 bottom-[calc(0.75rem+env(safe-area-inset-bottom))] z-30 mx-auto grid h-[4.25rem] max-w-md auto-cols-fr grid-flow-col items-center rounded-[1.6rem] bg-navy-950 px-1.5 shadow-[0_16px_40px_-8px_rgb(0_0_0/0.5)] ring-1 ring-white/10 print:hidden lg:hidden">
        {tab(["/admin", "Início", Home])}
        {first && tab(first)}
        {create.length > 0 && (
          <button type="button" aria-label="Criar" onClick={() => setCreating(true)} className="btn-shine mx-auto grid h-13 w-13 place-items-center rounded-2xl bg-accent-500 text-navy-950 transition duration-200 active:scale-90">
            <Plus aria-hidden strokeWidth={2.5} className={cn("h-6 w-6 transition duration-300", creating && "rotate-135")} />
          </button>
        )}
        {rest.map(tab)}
        <button type="button" aria-label="Abrir menu" onClick={onMenu} className={cn(item, "text-navy-300")}><Menu aria-hidden className="h-[1.375rem] w-[1.375rem]" />Menu</button>
      </nav>
      {creating && (
        <Sheet title="Criar" onClose={() => setCreating(false)}>
          <ul className="stagger-list grid grid-cols-2 gap-3">
            {create.map((c) => {
              const Icon = CREATE_ICON[c.id] ?? Plus;
              return (
                <li key={c.id} className="last:odd:col-span-2">
                  <Link href={c.href} onClick={() => setCreating(false)} className="flex h-full flex-col rounded-2xl bg-neutral-100 p-4 transition active:scale-95">
                    <span aria-hidden className="grid h-10 w-10 place-items-center rounded-xl bg-navy-950 text-accent-500"><Icon className="h-5 w-5" /></span>
                    <span className="mt-3 text-sm font-semibold text-navy-950">{c.label}</span>
                    <span className="mt-0.5 text-xs leading-snug text-neutral-600">{c.note}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </Sheet>
      )}
    </>
  );
}

const item = "relative flex h-full flex-col items-center justify-center gap-1 rounded-2xl text-[11px] font-medium transition duration-200 active:scale-90";
