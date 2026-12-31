"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Package, PackagePlus, UserRound, type LucideIcon } from "lucide-react";
import { NavigationProgress } from "@/components/layout/navigation-progress";
import { SignOutButton } from "@/components/layout/user-menu";
import { Logo } from "@/components/ui";
import { SideBadge } from "@/components/ui/side";
import { cn } from "@/lib/utils/format";

const TABS: [string, string, LucideIcon][] = [["/fornecedor", "Meus lotes", Package], ["/fornecedor/oferecer", "Oferecer", PackagePlus], ["/fornecedor/conta", "Conta", UserRound]];
const active = (href: string, path: string) => (href === "/fornecedor" ? path === href || path.startsWith("/fornecedor/lotes") : path.startsWith(href));

/** Moldura da área do fornecedor: a mesma barra da loja, com a caixa laranja que marca o lado dele no sistema todo. */
export function SupplierShell({ prepare, children }: { /** lotes com venda para separar */ prepare: number; children: React.ReactNode }) {
  const path = usePathname();
  const say = (href: string, label: string) => (href === "/fornecedor" && prepare ? `${label}: ${prepare} com venda para separar` : label);
  const badge = (href: string, className: string) => href === "/fornecedor" && prepare > 0 && <span key={prepare} aria-hidden className={cn("animate-pop absolute grid h-[1.125rem] min-w-[1.125rem] place-items-center rounded-full bg-orange-500 px-1 text-[10px] font-semibold tabular-nums text-navy-950", className)}>{prepare > 99 ? "99+" : prepare}</span>;
  return (
    <div className="shell flex min-h-dvh flex-col">
      <NavigationProgress full />
      <header className="top-bar sticky top-0 z-20 bg-navy-950 text-white lg:border-b lg:border-neutral-200/80 lg:bg-white/85 lg:text-neutral-700 lg:backdrop-blur">
        <div className="mx-auto flex h-14 max-w-5xl items-center gap-3 pl-5 pr-4 sm:px-8 lg:h-16">
          <Link href="/fornecedor" aria-label="LIBARA, meus lotes" className="hit"><span className="block lg:hidden"><Logo size="sm" inverted /></span><span className="hidden lg:block"><Logo /></span></Link>
          <span className="ml-auto lg:ml-0"><SideBadge side="supplier" /></span>
          <nav aria-label="Atalhos" className="ml-auto hidden items-center gap-1 lg:flex">
            {TABS.map(([href, label, Icon]) => (
              <Link key={href} href={href} aria-label={say(href, label)} aria-current={active(href, path) ? "page" : undefined}
                className={cn("relative flex h-10 items-center gap-2 rounded-xl px-3.5 text-sm font-medium transition hover:bg-neutral-100", active(href, path) ? "text-navy-950" : "text-neutral-600")}>
                <Icon aria-hidden className={cn("h-[1.125rem] w-[1.125rem]", active(href, path) && "text-orange-600")} />{label}{badge(href, "-top-0.5 left-6")}
              </Link>
            ))}
            <SignOutButton />
          </nav>
        </div>
      </header>
      <main className="stagger-page mx-auto w-full max-w-5xl flex-1 px-4 pb-32 pt-6 sm:px-8 sm:pt-8 lg:pb-12">{children}</main>
      <nav aria-label="Atalhos do celular" className="fixed inset-x-3 bottom-[calc(0.75rem+env(safe-area-inset-bottom))] z-30 mx-auto grid h-[4.25rem] max-w-md grid-cols-3 items-center rounded-[1.6rem] bg-navy-950 px-1.5 shadow-[0_16px_40px_-8px_rgb(0_0_0/0.5)] ring-1 ring-white/10 lg:hidden">
        {TABS.map(([href, label, Icon]) => {
          const on = active(href, path);
          return (
            <Link key={href} href={href} aria-label={say(href, label)} aria-current={on ? "page" : undefined}
              className={cn("relative flex h-full flex-col items-center justify-center gap-1 rounded-2xl text-[11px] font-medium transition duration-200 active:scale-90", on ? "text-white" : "text-navy-300")}>
              <span aria-hidden className={cn("absolute top-1 h-1 w-1 rounded-[30%] bg-orange-500 transition duration-300 ease-spring", on ? "scale-150 rotate-45" : "scale-0")} />
              <span className="relative"><Icon aria-hidden className={cn("h-[1.375rem] w-[1.375rem] transition duration-300", on && "text-orange-400")} />{badge(href, "-right-2.5 -top-2")}</span>{label}
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
