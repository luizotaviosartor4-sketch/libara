"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import { ArrowUpRight, Bell, KeyRound, LogOut, Store, X } from "lucide-react";
import { signOutAction } from "@/app/(auth)/actions";
import { Logo } from "@/components/ui";
import { useDragClose } from "@/components/ui/use-drag-close";
import { cn } from "@/lib/utils/format";
import type { VisibleNavItem } from "@/lib/auth/permissions";
import { AdminNav, isActive } from "./admin-nav";
import { BottomBar, type CreateItem } from "./bottom-bar";
import { NavigationProgress } from "./navigation-progress";

type Props = {
  items: VisibleNavItem[];
  user: { name: string; role: string };
  unread: number;
  create: CreateItem[];
  children: React.ReactNode;
};

export function AdminShell({ items, user, unread, create, children }: Props) {
  const pathname = usePathname();
  const drawer = useRef<HTMLDialogElement>(null);
  const drag = useDragClose(drawer, "x", () => drawer.current?.close());
  const current = items.find((i) => isActive(i.href, pathname))?.label
    ?? (pathname.startsWith("/admin/notificacoes") ? "Notificações" : "LIBARA OS");

  // Fecha o menu do celular ao voltar pelo navegador; no toque em um link, fecha na hora.
  useEffect(() => { drawer.current?.close(); }, [pathname]);

  return (
    <div className="shell min-h-dvh print:!block lg:grid lg:grid-cols-[272px_minmax(0,1fr)]">
      <div className="contents print:hidden"><NavigationProgress /></div>
      <aside className="brand-surface hidden print:!hidden lg:sticky lg:top-0 lg:flex lg:h-dvh lg:flex-col">
        <Sidebar items={items} user={user} />
      </aside>

      {/* <dialog> nativo: prende o foco, fecha com Esc e bloqueia o fundo. */}
      <dialog
        ref={drawer}
        {...drag}
        aria-label="Menu"
        onClick={(e) => { if (e.target === e.currentTarget || (e.target as Element).closest("a")) e.currentTarget.close(); }}
        className="drawer m-0 h-dvh max-h-none w-[min(18rem,85vw)] max-w-none bg-navy-950 p-0 backdrop:bg-black/60 backdrop:backdrop-blur-sm lg:hidden"
      >
        <div className="brand-surface flex h-full flex-col">
          <Sidebar items={items} user={user} onClose={() => drawer.current?.close()} />
        </div>
      </dialog>

      <div className="min-w-0">
        <header className="top-bar print:hidden sticky top-0 z-20 flex h-14 items-center gap-1 bg-navy-950 pl-5 pr-2 text-white sm:px-8 lg:h-16 lg:border-b lg:border-neutral-200/80 lg:bg-white/85 lg:px-8 lg:text-neutral-700 lg:backdrop-blur">
          <Link href="/admin" aria-label="LIBARA OS — início" className="hit lg:hidden"><Logo size="sm" inverted className="block" /></Link>
          <p className="hidden min-w-0 truncate text-sm font-medium lg:block">{current}</p>
          <span className="flex-1" />
          <Link href="/admin/notificacoes"
            aria-label={unread ? `Notificações: ${unread} não ${unread === 1 ? "lida" : "lidas"}` : "Notificações"}
            className="relative grid h-11 w-11 place-items-center rounded-xl transition hover:bg-white/10 active:scale-90 lg:hover:bg-neutral-100">
            <Bell aria-hidden className={cn("h-5 w-5 origin-top", unread > 0 && "animate-bell")} />
            {unread > 0 && (
              <span aria-hidden className="animate-pop absolute right-1.5 top-1.5 grid h-4 min-w-4 place-items-center rounded-full bg-accent-500 px-1 text-[10px] font-semibold text-navy-950">
                {unread > 99 ? "99+" : unread}
              </span>
            )}
          </Link>
        </header>
        <main className="stagger-page mx-auto max-w-6xl px-4 pb-32 pt-6 print:max-w-none print:p-0 sm:px-8 sm:pt-8 lg:pb-8">{children}</main>
      </div>
      <BottomBar items={items} create={create} onMenu={() => drawer.current?.showModal()} />
    </div>
  );
}

function Sidebar({ items, user, onClose }: Pick<Props, "items" | "user"> & { onClose?: () => void }) {
  return (
    <>
      <div className="flex h-16 shrink-0 items-center justify-between pl-6 pr-3">
        <Link href="/admin" aria-label="LIBARA OS — início" className="flex items-end gap-2">
          <Logo inverted className="block" />
          <span aria-hidden className="mb-px rounded border border-navy-600 px-1.5 py-0.5 text-[10px] font-semibold leading-none text-navy-100">OS</span>
        </Link>
        {onClose && (
          <button type="button" onClick={onClose} aria-label="Fechar menu"
            className="grid h-10 w-10 place-items-center rounded-lg text-navy-100 hover:bg-navy-800">
            <X aria-hidden className="h-5 w-5" />
          </button>
        )}
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto"><AdminNav items={items} /></div>
      <Link href="/loja" className="group mx-3 mb-2 flex shrink-0 items-center gap-2.5 rounded-xl bg-white/5 px-3 py-2.5 text-sm font-medium text-white ring-1 ring-inset ring-white/10 transition hover:bg-white/10 active:scale-[0.97] lg:py-2">
        <Store aria-hidden className="h-4 w-4 text-accent-500" /><span className="flex-1">Ver a loja</span><ArrowUpRight aria-hidden className="h-4 w-4 text-navy-300 transition group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
      </Link>
      <div className="flex shrink-0 items-center gap-1 border-t border-navy-800 py-3 pl-6 pr-3">
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium text-white">{user.name}</p>
          <p className="truncate text-xs text-navy-300">{user.role}</p>
        </div>
        <Link href="/redefinir-senha" aria-label="Alterar senha" title="Alterar senha"
          className="grid h-10 w-10 shrink-0 place-items-center rounded-lg text-navy-200 hover:bg-navy-800 hover:text-white">
          <KeyRound aria-hidden className="h-4 w-4" />
        </Link>
        <form action={signOutAction}>
          <button type="submit" aria-label="Sair" title="Sair"
            className="grid h-10 w-10 place-items-center rounded-lg text-navy-200 hover:bg-navy-800 hover:text-white">
            <LogOut aria-hidden className="h-4 w-4" />
          </button>
        </form>
      </div>
    </>
  );
}
