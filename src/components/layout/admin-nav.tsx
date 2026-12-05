"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BadgePercent, Building2, FileBarChart, Handshake, Landmark, LayoutDashboard, Package,
  Settings, ShoppingCart, Sparkles, Truck, Users, Warehouse, type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/utils/format";

const ICONS: Record<string, LucideIcon> = {
  BadgePercent, Building2, FileBarChart, Handshake, Landmark, LayoutDashboard, Package,
  Settings, ShoppingCart, Sparkles, Truck, Users, Warehouse,
};

export function AdminNav({ items }: { items: { href: string; label: string; icon: string }[] }) {
  const pathname = usePathname();
  return (
    <nav className="flex gap-1 overflow-x-auto px-3 pb-3 lg:flex-col lg:overflow-visible lg:pb-0">
      {items.map((item) => {
        const Icon = ICONS[item.icon] ?? LayoutDashboard;
        const active = item.href === "/admin" ? pathname === "/admin" : pathname.startsWith(item.href);
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "flex shrink-0 items-center gap-3 rounded-lg px-3 py-2 text-sm transition-colors",
              active ? "bg-navy-800 text-white" : "text-navy-200 hover:bg-navy-900 hover:text-white",
            )}
          >
            <Icon className={cn("h-4 w-4", active && "text-accent-400")} />
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}
