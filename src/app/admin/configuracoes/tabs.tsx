"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils/format";

/** Etiquetas dentro do topo. No celular quebram em linhas: nenhuma seção fica escondida fora da tela. */
export function SettingsTabs({ tabs }: { tabs: { href: string; label: string }[] }) {
  const pathname = usePathname();
  return (
    <nav aria-label="Seções de configurações" className="flex flex-wrap gap-2">
      {tabs.map((t) => (
        <Link key={t.href} href={t.href} aria-current={pathname === t.href ? "page" : undefined}
          className={cn("grid h-10 place-items-center rounded-xl px-3.5 text-sm font-medium transition active:scale-95",
            pathname === t.href ? "bg-accent-500 text-navy-950" : "bg-white/10 text-navy-100 ring-1 ring-inset ring-white/10 hover:bg-white/15 hover:text-white")}>
          {t.label}
        </Link>
      ))}
    </nav>
  );
}
