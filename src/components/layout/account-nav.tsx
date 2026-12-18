"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils/format";

const ITEMS = [
  { href: "/conta", label: "Minha empresa" },
  { href: "/conta/favoritos", label: "Favoritos" },
  { href: "/produtos", label: "Catálogo" },
];

export function AccountNav() {
  const pathname = usePathname();
  return (
    <nav className="mx-auto flex max-w-6xl gap-1 overflow-x-auto px-4 sm:px-6">
      {ITEMS.map((i) => {
        const active = i.href === "/conta" ? pathname === "/conta" : pathname.startsWith(i.href);
        return (
          <Link key={i.href} href={i.href} aria-current={active ? "page" : undefined}
            className={cn("shrink-0 border-b-2 px-3 py-2.5 text-sm font-medium transition-colors",
              active ? "border-accent-600 text-navy-950" : "border-transparent text-neutral-500 hover:text-neutral-800")}>
            {i.label}
          </Link>
        );
      })}
    </nav>
  );
}
