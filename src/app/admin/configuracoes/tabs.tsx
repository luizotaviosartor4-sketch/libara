"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils/format";

export function SettingsTabs({ tabs }: { tabs: { href: string; label: string }[] }) {
  const pathname = usePathname();
  return (
    <nav aria-label="Seções de configurações" className="flex gap-1 overflow-x-auto border-b border-neutral-200">
      {tabs.map((t) => (
        <Link key={t.href} href={t.href} aria-current={pathname === t.href ? "page" : undefined}
          className={cn("shrink-0 border-b-2 px-4 py-2.5 text-sm font-medium transition-colors",
            pathname === t.href ? "border-accent-600 text-navy-950" : "border-transparent text-neutral-600 hover:text-neutral-900")}>
          {t.label}
        </Link>
      ))}
    </nav>
  );
}
