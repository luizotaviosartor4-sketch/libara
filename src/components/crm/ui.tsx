import Link from "next/link";
import { Badge, Card } from "@/components/ui";
import { cn } from "@/lib/utils/format";

export function PageHeader({
  title, description, actions,
}: { title: string; description?: string; actions?: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        <h1 className="text-2xl font-semibold tracking-tight text-navy-950">{title}</h1>
        {description && <p className="mt-1 max-w-2xl text-sm text-neutral-500">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

/** Indicador numérico. Sem dado real, mostra "—" e a explicação, nunca um número inventado. */
export function Stat({
  label, value, hint, href, tone,
}: { label: string; value: string | number | null | undefined; hint?: string; href?: string; tone?: "warn" | "good" }) {
  const empty = value === null || value === undefined || value === "" || value === "—";
  const body = (
    <Card className={cn("h-full p-4 transition-colors", href && "hover:border-accent-300")}>
      <p className="text-xs font-medium uppercase tracking-wide text-neutral-500">{label}</p>
      <p className={cn("mt-2 text-2xl font-semibold tabular-nums",
        empty ? "text-neutral-300" : tone === "warn" ? "text-amber-700" : tone === "good" ? "text-emerald-700" : "text-navy-950")}>
        {empty ? "—" : value}
      </p>
      {hint && <p className="mt-1 text-xs text-neutral-500">{hint}</p>}
    </Card>
  );
  return href ? <Link href={href} className="block">{body}</Link> : body;
}

export function EmptyState({ title, children, action }: { title: string; children?: React.ReactNode; action?: React.ReactNode }) {
  return (
    <div className="rounded-xl border border-dashed border-neutral-300 bg-white px-6 py-10 text-center">
      <p className="font-medium text-navy-950">{title}</p>
      {children && <div className="mx-auto mt-1 max-w-md text-sm text-neutral-500">{children}</div>}
      {action && <div className="mt-4 flex justify-center">{action}</div>}
    </div>
  );
}

export function DemoBadge({ show }: { show: boolean | null | undefined }) {
  return show ? <Badge tone="amber">DEMO</Badge> : null;
}

/** Liga/desliga a inclusão dos dados de demonstração preservando os outros filtros. */
export function DemoToggle({ path, params, on }: { path: string; params: Record<string, string | undefined>; on: boolean }) {
  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v && k !== "demo") qs.set(k, v);
  if (!on) qs.set("demo", "1");
  const href = `${path}${qs.size ? `?${qs}` : ""}`;
  return (
    <Link href={href}
      className={cn("inline-flex h-8 items-center gap-2 rounded-full border px-3 text-xs font-medium transition-colors",
        on ? "border-amber-300 bg-amber-50 text-amber-900" : "border-neutral-300 bg-white text-neutral-600 hover:bg-neutral-50")}>
      <span className={cn("h-2 w-2 rounded-full", on ? "bg-amber-500" : "bg-neutral-300")} />
      {on ? "Incluindo demonstração" : "Incluir demonstração"}
    </Link>
  );
}

export function Table({ head, children, empty }: { head: string[]; children: React.ReactNode; empty?: boolean }) {
  return (
    <Card className="overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[640px] text-left text-sm">
          <thead className="border-b border-neutral-200 bg-neutral-50 text-xs uppercase tracking-wide text-neutral-500">
            <tr>{head.map((h) => <th key={h} className="px-4 py-3 font-medium">{h}</th>)}</tr>
          </thead>
          <tbody className="divide-y divide-neutral-100">{children}</tbody>
        </table>
      </div>
      {empty && <p className="px-4 py-8 text-center text-sm text-neutral-500">Nada encontrado com estes filtros.</p>}
    </Card>
  );
}

export function FilterTabs({ items, active }: { items: { key: string; label: string; href: string; count?: number }[]; active: string }) {
  return (
    <nav className="flex gap-1 overflow-x-auto border-b border-neutral-200">
      {items.map((t) => (
        <Link key={t.key} href={t.href}
          className={cn("shrink-0 border-b-2 px-4 py-2.5 text-sm font-medium transition-colors",
            active === t.key ? "border-accent-600 text-accent-700" : "border-transparent text-neutral-500 hover:text-neutral-800")}>
          {t.label}{t.count !== undefined && <span className="ml-1.5 text-xs text-neutral-400">{t.count}</span>}
        </Link>
      ))}
    </nav>
  );
}

export function SectionTitle({ children, action }: { children: React.ReactNode; action?: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <h2 className="text-base font-semibold text-navy-950">{children}</h2>
      {action}
    </div>
  );
}

export function KeyValues({ items }: { items: [string, React.ReactNode][] }) {
  return (
    <dl className="grid grid-cols-1 gap-x-6 gap-y-3 text-sm sm:grid-cols-2">
      {items.map(([k, v]) => (
        <div key={k} className="min-w-0">
          <dt className="text-xs text-neutral-500">{k}</dt>
          <dd className="mt-0.5 break-words text-neutral-900">{v === null || v === undefined || v === "" ? "—" : v}</dd>
        </div>
      ))}
    </dl>
  );
}

export function ErrorFromQuery({ message }: { message?: string }) {
  if (!message) return null;
  return <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-900">{message}</div>;
}
