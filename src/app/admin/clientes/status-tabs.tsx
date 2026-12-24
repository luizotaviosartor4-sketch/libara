"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Ban, BadgeCheck, CircleX, Clock } from "lucide-react";
import { RollingNumber } from "@/components/ui";
import { cn } from "@/lib/utils/format";
import type { CustomerStatus } from "@/lib/auth/session";

export const TABS = [
  { key: "pending", label: "Aguardando aprovação", icon: Clock, tone: "bg-amber-100 text-amber-800" },
  { key: "approved", label: "Aprovados", icon: BadgeCheck, tone: "bg-accent-100 text-accent-700" },
  { key: "blocked", label: "Bloqueados", icon: Ban, tone: "bg-neutral-200 text-neutral-700" },
  { key: "rejected", label: "Reprovados", icon: CircleX, tone: "bg-red-100 text-red-700" },
] as const satisfies readonly { key: CustomerStatus; [k: string]: unknown }[];

/** As quatro situações, sempre visíveis. O destaque desliza na hora do toque, antes de a lista chegar. */
export function StatusTabs({ active, counts, q }: { active: CustomerStatus; counts: Record<CustomerStatus, number>; q: string }) {
  const [selected, setSelected] = useState(active);
  useEffect(() => { setSelected(active); }, [active]);
  const index = TABS.findIndex((t) => t.key === selected);

  return (
    <nav aria-label="Situação do cadastro" className="lift relative grid auto-rows-fr grid-cols-2 gap-3 lg:grid-cols-4">
      {TABS.map(({ key, label, icon: Icon, tone }) => {
        const on = key === selected;
        return (
          <Link key={key} href={`/admin/clientes?${new URLSearchParams({ status: key, ...(q && { q }) })}`} scroll={false}
            aria-current={key === active ? "page" : undefined} onClick={(e) => { if (!e.metaKey && !e.ctrlKey) setSelected(key); }}
            className="group rounded-[var(--radius-card)] border border-neutral-200/80 bg-white p-4 shadow-card">
            {/* z-20: acima do destaque, que passa por cima do cartão branco. */}
            <span className="relative z-20 block transition-transform duration-200 group-active:scale-95">
              <span aria-hidden className={cn("grid h-9 w-9 place-items-center rounded-xl transition duration-300", on ? "rotate-[-8deg] scale-110 bg-accent-500 text-navy-950" : cn(tone, "group-hover:scale-110"))}>
                <Icon className="h-[1.125rem] w-[1.125rem]" />
              </span>
              <span className={cn("mt-3 block text-3xl font-semibold tabular-nums tracking-tight transition-colors duration-300", on ? "text-white" : "text-navy-950")}>
                <RollingNumber value={counts[key]} />
              </span>
              <span className={cn("mt-0.5 block text-sm leading-snug transition-colors duration-300", on ? "text-navy-100" : "text-neutral-600")}>{label}</span>
            </span>
          </Link>
        );
      })}
      <span aria-hidden className="tab-glider brand-surface pointer-events-none absolute z-10 rounded-[var(--radius-card)] shadow-lg"
        style={{ "--i": index, "--col": index % 2, "--row": Math.floor(index / 2) } as React.CSSProperties} />
    </nav>
  );
}
