"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import {
  Boxes, Building2, ChevronDown, Factory, FileBarChart, Filter, Gauge, Handshake, LayoutDashboard, Megaphone, MessageCircle, Package, PackageSearch, Settings,
  ShoppingCart, Sparkles, Target, TrendingUp, Truck, Users, Warehouse, type LucideIcon,
} from "lucide-react";
import type { VisibleNavItem } from "@/lib/auth/permissions";
import { cn } from "@/lib/utils/format";

const ICONS: Record<string, LucideIcon> = {
  Boxes, Building2, Factory, FileBarChart, Filter, Gauge, Handshake, LayoutDashboard, Megaphone, MessageCircle, Package, PackageSearch, Settings,
  ShoppingCart, Sparkles, Target, TrendingUp, Truck, Users, Warehouse,
};

export function isActive(href: string, pathname: string) {
  return href === "/admin" ? pathname === "/admin" : pathname === href || pathname.startsWith(`${href}/`);
}

export function AdminNav({ items }: { items: VisibleNavItem[] }) {
  const pathname = usePathname();
  const groups = [...new Set(items.map((i) => i.group))];
  const nav = useRef<HTMLElement>(null);

  // Menu maior que a tela: mostra o item aberto, rolando só o menu e nunca a página.
  useEffect(() => {
    const link = nav.current?.querySelector<HTMLElement>("[aria-current]");
    const box = nav.current?.parentElement;
    if (!link || !box || box.scrollHeight <= box.clientHeight) return;
    const l = link.getBoundingClientRect(), b = box.getBoundingClientRect();
    if (l.top < b.top || l.bottom > b.bottom) box.scrollTop += l.top - b.top - (b.height - l.height) / 2;
  }, [pathname]);

  return (
    <nav ref={nav} aria-label="Módulos" className="space-y-1.5 px-3 py-2">
      {groups.map((group, i) => {
        const own = items.filter((x) => x.group === group);
        const list = <ul className="space-y-0.5">{own.map((item) => <li key={item.href}><NavEntry item={item} active={isActive(item.href, pathname)} /></li>)}</ul>;
        const motion = { className: "group/nav animate-slide-in", style: { animationDelay: `${60 + i * 50}ms` } };
        if (!group) return <div key="inicio" {...motion}>{list}</div>;
        // Quem tem poucos itens vê tudo aberto; para os demais, abre o grupo da tela atual.
        const open = items.length <= 10 || own.some((x) => isActive(x.href, pathname));
        return (
          <details key={group} open={open} {...motion}>
            <summary className="flex cursor-pointer list-none items-center justify-between rounded-xl px-3 py-2.5 text-sm font-medium text-navy-200 transition hover:bg-white/5 hover:text-white lg:py-2 [&::-webkit-details-marker]:hidden">
              {group}<ChevronDown aria-hidden className="h-4 w-4 transition duration-300 group-open/nav:rotate-180" />
            </summary>
            <div className="pt-0.5">{list}</div>
          </details>
        );
      })}
    </nav>
  );
}

function NavEntry({ item, active }: { item: VisibleNavItem; active: boolean }) {
  const Icon = ICONS[item.icon] ?? LayoutDashboard;
  const base = "flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm lg:py-1.5";

  // Módulo de fase futura: aparece no mapa do sistema, mas não finge ser um link.
  if (!item.available) {
    return (
      <span className={cn(base, "cursor-default text-navy-300/80")}>
        <Icon aria-hidden className="h-4 w-4 shrink-0 opacity-70" />
        <span className="min-w-0 flex-1 truncate">{item.label}</span>
        <span className="shrink-0 text-[11px] text-navy-300">Fase {item.phase}</span>
      </span>
    );
  }
  return (
    <Link
      href={item.href}
      aria-current={active ? "page" : undefined}
      className={cn(base, "transition active:scale-[0.97]", active ? "bg-white/10 font-medium text-white ring-1 ring-inset ring-white/10" : "text-navy-100 hover:bg-white/5 hover:text-white")}
    >
      <Icon aria-hidden className={cn("h-4 w-4 shrink-0", active ? "text-accent-500" : "text-navy-300")} />
      <span className="min-w-0 flex-1 truncate">{item.label}</span>
    </Link>
  );
}
