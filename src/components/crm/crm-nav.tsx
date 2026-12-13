"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils/format";

export type CrmNavItem = { href: string; label: string };

export function CrmNav({ items }: { items: CrmNavItem[] }) {
  const pathname = usePathname();
  return (
    <nav aria-label="Seções do CRM" className="-mx-4 flex gap-1 overflow-x-auto px-4 pb-1 sm:mx-0 sm:px-0">
      {items.map((item) => {
        const active = item.href === "/admin/crm" ? pathname === "/admin/crm" : pathname.startsWith(item.href);
        return (
          <Link key={item.href} href={item.href} aria-current={active ? "page" : undefined}
            className={cn("shrink-0 rounded-full px-3.5 py-1.5 text-sm font-medium transition-colors",
              active ? "bg-navy-950 text-white" : "text-neutral-600 hover:bg-neutral-100 hover:text-navy-950")}>
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}
