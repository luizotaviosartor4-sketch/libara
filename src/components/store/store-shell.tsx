"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { ClipboardList, LayoutDashboard, ShoppingCart, Store, UserRound, type LucideIcon } from "lucide-react";
import { NavigationProgress } from "@/components/layout/navigation-progress";
import { SignOutButton } from "@/components/layout/user-menu";
import { ButtonLink, Logo } from "@/components/ui";
import { CartBar } from "@/components/store/cart-bar";
import { rememberTrack } from "@/components/store/lead-fields";
import { cn } from "@/lib/utils/format";

/** Mudanças do carrinho que ainda não chegaram ao servidor: enquanto houver, o pedido não pode ser enviado. */
const Saving = createContext<{ saving: boolean; track: (delta: 1 | -1) => void }>({ saving: false, track: () => {} });
export const useCartSaving = () => useContext(Saving);

const BAR_LINK = "rounded-lg px-2 py-3 text-sm min-[24rem]:px-3 font-medium text-white transition hover:bg-white/10 active:scale-95 lg:text-neutral-700 lg:hover:bg-neutral-100";
const FOOTER = [["/vender-estoque", "Vender estoque parado"], ["/calculadora", "Calculadora de revenda"], ["/privacidade", "Privacidade"]] as const;
type Visitor = "visitor" | "staff" | "customer" | "supplier";
const TABS: [string, string, LucideIcon][] = [["/loja", "Loja", Store], ["/conta/pedidos", "Pedidos", ClipboardList], ["/loja/carrinho", "Carrinho", ShoppingCart], ["/conta", "Conta", UserRound]];
const active = (href: string, path: string) =>
  href === "/conta" ? path === href : href === "/conta/pedidos" ? path.startsWith(href) || path.startsWith("/conta/ofertas") : href === "/loja" ? path === href || (path.startsWith("/loja/") && path !== "/loja/carrinho") : path === href || path.startsWith(`${href}/`);

/** Moldura da loja e da conta do lojista: barra da marca, atalhos embaixo no celular e em cima no computador. */
export function StoreShell({ who, cart: { count: cart, total, min }, answered, showStore, children }: { who: Visitor; cart: { count: number; total: number; min: number }; /** ofertas respondidas, esperando o lojista */ answered: number; showStore: boolean; children: React.ReactNode }) {
  const path = usePathname();
  const [count, setCount] = useState(0);
  const track = useCallback((delta: 1 | -1) => setCount((n) => n + delta), []);
  const saving = useMemo(() => ({ saving: count > 0, track }), [count, track]);
  const customer = who === "customer";
  const bar = customer && cart > 0 && path === "/loja";
  useEffect(() => { rememberTrack(); }, []);
  const badges: Record<string, number> = { "/loja/carrinho": cart, "/conta/pedidos": answered };
  const badge = (href: string, className: string) => { const n = badges[href] ?? 0; return n > 0 && (
    <span key={n} aria-hidden className={cn("animate-pop absolute grid h-[1.125rem] min-w-[1.125rem] place-items-center rounded-full bg-accent-500 px-1 text-[10px] font-semibold tabular-nums text-navy-950", className)}>{n > 99 ? "99+" : n}</span>
  ); };
  const say = (href: string, label: string) => (href === "/loja/carrinho" && cart > 0 ? `Carrinho: ${cart} ${cart === 1 ? "produto" : "produtos"}`
    : href === "/conta/pedidos" && answered > 0 ? `Pedidos: ${answered} ${answered === 1 ? "oferta respondida" : "ofertas respondidas"}` : label);
  return (
    <Saving.Provider value={saving}>
      <div className="shell flex min-h-dvh flex-col">
        <NavigationProgress full />
        <header className="top-bar sticky top-0 z-20 bg-navy-950 text-white lg:border-b lg:border-neutral-200/80 lg:bg-white/85 lg:text-neutral-700 lg:backdrop-blur">
          <div className="mx-auto flex h-14 max-w-6xl items-center gap-1 pl-5 pr-4 sm:px-8 lg:h-16">
            <Link href="/" aria-label="LIBARA, início" className="hit"><span className="block lg:hidden"><Logo size="sm" inverted /></span><span className="hidden lg:block"><Logo /></span></Link>
            <span className="flex-1" />
            {customer ? (
              <>
                <nav aria-label="Atalhos" className="hidden items-center gap-1 lg:flex">
                  {TABS.map(([href, label, Icon]) => (
                    <Link key={href} href={href} aria-label={say(href, label)} aria-current={active(href, path) ? "page" : undefined}
                      className={cn("relative flex h-10 items-center gap-2 rounded-xl px-3.5 text-sm font-medium transition hover:bg-neutral-100", active(href, path) ? "text-navy-950" : "text-neutral-600")}>
                      <Icon aria-hidden className={cn("h-[1.125rem] w-[1.125rem]", active(href, path) && "text-accent-700")} />{label}{badge(href, "-top-0.5 left-6")}
                    </Link>
                  ))}
                </nav>
                <span className="hidden lg:block"><SignOutButton /></span>
              </>
            ) : who !== "visitor" ? (
              <>
                {showStore && path !== "/loja" && <Link href="/loja" className={BAR_LINK}>Loja</Link>}
                <ButtonLink href={who === "staff" ? "/admin" : "/fornecedor"} size="sm"><LayoutDashboard aria-hidden className="h-4 w-4" />{who === "staff" ? "Painel" : "Meus lotes"}</ButtonLink>
              </>
            ) : (
              <>
                {showStore && path !== "/loja" && <Link href="/loja" className={BAR_LINK}>Loja</Link>}
                <Link href="/entrar" className={BAR_LINK}>Entrar</Link>
                <ButtonLink href="/cadastro" size="sm" className="shrink-0">Cadastrar</ButtonLink>
              </>
            )}
          </div>
        </header>
        <main className="stagger-page mx-auto w-full max-w-6xl flex-1 px-4 pb-12 pt-6 sm:px-8 sm:pt-8">{children}</main>
        <footer className={cn("border-t border-neutral-200/80 bg-white", customer && "max-lg:pb-28", (bar || path.startsWith("/loja/")) && customer && "max-lg:pb-48")}>
          <div className="mx-auto flex max-w-6xl flex-col gap-2 px-5 py-7 text-sm text-neutral-600 sm:flex-row sm:items-center sm:justify-between sm:px-8">
            <span className="self-start sm:self-auto"><Logo size="sm" /></span>
            <nav aria-label="Rodapé" className="flex flex-wrap gap-x-5 gap-y-1">
              {FOOTER.map(([href, label]) => <Link key={href} href={href} className="py-2.5 hover:text-navy-950 hover:underline">{label}</Link>)}
            </nav>
          </div>
        </footer>
        {bar && <CartBar count={cart} total={total} min={min} saving={count > 0} />}
        {customer && (
          <nav aria-label="Atalhos do celular" className="fixed inset-x-3 bottom-[calc(0.75rem+env(safe-area-inset-bottom))] z-30 mx-auto grid h-[4.25rem] max-w-md grid-cols-4 items-center rounded-[1.6rem] bg-navy-950 px-1.5 shadow-[0_16px_40px_-8px_rgb(0_0_0/0.5)] ring-1 ring-white/10 lg:hidden">
            {TABS.map(([href, label, Icon]) => {
              const on = active(href, path);
              return (
                <Link key={href} href={href} aria-label={say(href, label)} aria-current={on ? "page" : undefined}
                  className={cn("relative flex h-full flex-col items-center justify-center gap-1 rounded-2xl text-[11px] font-medium transition duration-200 active:scale-90", on ? "text-white" : "text-navy-300")}>
                  <span aria-hidden className={cn("absolute top-1 h-1 w-1 rounded-[30%] bg-accent-500 transition duration-300 ease-spring", on ? "scale-150 rotate-45" : "scale-0")} />
                  <span className="relative"><Icon aria-hidden className={cn("h-[1.375rem] w-[1.375rem] transition duration-300", on && "text-accent-500")} />{badge(href, "-right-2.5 -top-2")}</span>{label}
                </Link>
              );
            })}
          </nav>
        )}
      </div>
    </Saving.Provider>
  );
}
