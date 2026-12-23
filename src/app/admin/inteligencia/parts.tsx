import Link from "next/link";
import type { LucideIcon } from "lucide-react";
import { ButtonLink, Card, FloatingSquares } from "@/components/ui";
import { can, type requireStaff } from "@/lib/auth/session";
import { cn } from "@/lib/utils/format";

export const PAGE_SIZE = 20;
export type Search = Promise<Record<string, string | string[] | undefined>>;
type Session = Awaited<ReturnType<typeof requireStaff>>;

/** Abas que a pessoa pode ver: clientes exige acesso a clientes; as demais, a pedidos. */
export function intelTabs(session: Session) {
  if (!can(session, "orders.read")) return [];
  return [
    ...(can(session, "customers.read") ? [{ id: "clientes", label: "Clientes", href: "/admin/inteligencia" }] : []),
    { id: "produtos", label: "Produtos", href: "/admin/inteligencia/produtos" }, { id: "metas", label: "Metas", href: "/admin/inteligencia/metas" },
  ];
}

export function Hero({ session, active, text, children }: { session: Session; active: string; text: string; children?: React.ReactNode }) {
  const tabs = intelTabs(session);
  return (
    <section className="brand-surface relative overflow-hidden rounded-3xl p-6 text-white shadow-card sm:p-8">
      <FloatingSquares />
      <div className="stagger-list relative">
        <h1 className="text-3xl font-bold leading-tight sm:text-4xl">Inteligência comercial</h1>
        <p className="mt-1.5 max-w-xl text-sm text-navy-100">{text}</p>
        <nav aria-label="Inteligência comercial" className="mt-5 grid max-w-md rounded-2xl bg-white/10 p-1" style={{ gridTemplateColumns: `repeat(${tabs.length}, minmax(0, 1fr))` }}>
          {tabs.map((t) => (
            <Link key={t.id} href={t.href} aria-current={t.id === active ? "page" : undefined}
              className={cn("grid h-10 place-items-center rounded-xl text-sm font-medium transition active:scale-95", t.id === active ? "bg-accent-500 text-navy-950" : "text-navy-100 hover:text-white")}>{t.label}</Link>
          ))}
        </nav>
        {children}
      </div>
    </section>
  );
}

/** Indicador que também escolhe a lista abaixo. */
export function Pick({ icon: Icon, label, note, href, on, alert, wide, children }: { icon: LucideIcon; label: string; note?: string; href: string; on: boolean; alert?: boolean; /** no celular ocupa a linha toda, com o ícone ao lado */ wide?: boolean; children: React.ReactNode }) {
  return (
    <Link href={href} scroll={false} aria-current={on ? "true" : undefined} className="block h-full rounded-[var(--radius-card)]">
      <Card className={cn("group flex h-full p-3.5 transition duration-200 hover:-translate-y-0.5 hover:shadow-lg active:scale-[0.97] sm:p-4", wide ? "items-center gap-4 sm:flex-col sm:items-start sm:gap-0" : "flex-col", on && "ring-2 ring-accent-600")}>
        <span aria-hidden className={cn("grid h-9 w-9 shrink-0 place-items-center rounded-xl", alert ? "bg-accent-500 text-navy-950" : "bg-neutral-100 text-neutral-700")}><Icon className="h-[1.125rem] w-[1.125rem]" /></span>
        <span className={cn("text-3xl font-semibold tabular-nums tracking-tight text-navy-950", wide ? "sm:mt-3" : "mt-3")}>{children}</span>
        <span className="min-w-0 pt-0.5 text-sm leading-snug text-neutral-600">{label}{note && <span className="block text-xs">{note}</span>}</span>
      </Card>
    </Link>
  );
}

/** Lista vazia: diz o que falta para ter resultado. */
export function Nothing({ scene, title, text, children }: { scene: React.ReactNode; title: string; text: string; children?: React.ReactNode }) {
  return (
    <Card className="overflow-hidden px-6 pb-9 pt-7 text-center">
      {scene}
      <h2 className="mt-4 text-lg font-semibold text-navy-950">{title}</h2>
      <p className="mx-auto mt-1.5 max-w-sm text-sm leading-relaxed text-neutral-600">{text}</p>
      {children}
    </Card>
  );
}

export function Pages({ page, total, href }: { page: number; total: number; href: (n: number) => string }) {
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  if (pages < 2) return null;
  return (
    <nav aria-label="Páginas" className="flex items-center justify-center gap-3 text-sm text-neutral-600">
      {page > 1 && <ButtonLink href={href(page - 1)} variant="outline" size="sm">Anterior</ButtonLink>}
      Página {Math.min(page, pages)} de {pages}
      {page < pages && <ButtonLink href={href(page + 1)} variant="outline" size="sm">Próxima</ButtonLink>}
    </nav>
  );
}

/** Antes e agora, na mesma escala. */
export function Compare({ before, now, format, unit }: { before: number; now: number; format: (n: number) => string; unit: number }) {
  const max = Math.max(before, now, 1);
  return (
    <dl className="mt-3 space-y-1.5 text-xs">
      {[{ label: "Antes", hint: `nos ${unit} dias anteriores`, value: before, tone: "bg-navy-500" }, { label: "Agora", hint: `nos últimos ${unit} dias`, value: now, tone: "bg-chart" }].map((r) => (
        <div key={r.label} className="grid grid-cols-[2.75rem_minmax(0,1fr)_auto] items-center gap-2">
          <dt className="text-neutral-600">{r.label}<span className="sr-only"> ({r.hint})</span></dt>
          <dd aria-hidden className="h-2 overflow-hidden rounded-r bg-neutral-100"><span className={cn("animate-grow-x block h-full origin-left rounded-r", r.tone)} style={{ width: `${(r.value / max) * 100}%` }} /></dd>
          <dd className="min-w-16 text-right font-semibold tabular-nums text-navy-950">{format(r.value)}</dd>
        </div>
      ))}
    </dl>
  );
}
