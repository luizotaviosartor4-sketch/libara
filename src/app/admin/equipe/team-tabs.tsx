import Link from "next/link";
import { cn } from "@/lib/utils/format";

const TABS = [["tarefas", "Tarefas", "/admin/equipe"], ["pessoas", "Pessoas", "/admin/equipe/pessoas"]] as const;

export function TeamTabs({ active }: { active: (typeof TABS)[number][0] }) {
  return (
    <nav aria-label="Equipe e tarefas" className="grid max-w-sm grid-cols-2 rounded-2xl bg-neutral-200/70 p-1">
      {TABS.map(([key, label, href]) => (
        <Link key={key} href={href} aria-current={key === active ? "page" : undefined}
          className={cn("grid h-10 place-items-center rounded-xl text-sm font-medium transition active:scale-95", key === active ? "bg-white text-navy-950 shadow-sm" : "text-neutral-600 hover:text-navy-950")}>
          {label}
        </Link>
      ))}
    </nav>
  );
}
