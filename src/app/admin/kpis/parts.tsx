import Link from "next/link";
import { ArrowRight, Check as Tick, CircleAlert, Info, type LucideIcon } from "lucide-react";
import { Badge, ButtonLink, Card, RollingNumber } from "@/components/ui";
import type { AbcClass, Check, Step, Sync } from "@/lib/kpis";
import { cn } from "@/lib/utils/format";

const LOOK: Record<Sync["state"], { icon: LucideIcon; tone: string }> = {
  ok: { icon: Tick, tone: "bg-accent-500 text-navy-950" }, care: { icon: Tick, tone: "bg-accent-500 text-navy-950" }, alert: { icon: CircleAlert, tone: "bg-red-600 text-white" },
};
export function StatusCard({ status, at }: { status: Sync; at: string }) {
  const { icon: Icon, tone } = LOOK[status.state];
  return (
    <Card className={cn("flex items-start gap-4 p-5", status.state === "alert" && "ring-1 ring-red-300")}>
      <span aria-hidden className={cn("grid h-11 w-11 shrink-0 place-items-center rounded-2xl", tone)}><Icon className="h-5 w-5" /></span>
      <div className="min-w-0">
        <h2 className="text-lg font-semibold leading-snug text-navy-950">{status.title}</h2>
        <p className="mt-0.5 text-sm text-neutral-700">{status.text}</p>
        <p className="mt-1 text-xs text-neutral-600">Conferido agora, {at}.</p>
      </div>
    </Card>
  );
}

export function Plan({ steps }: { steps: Step[] }) {
  return (
    <Card className="p-5 sm:p-6">
      <h2 className="font-semibold text-navy-950">Plano de ação</h2>
      <p className="text-sm text-neutral-600">{steps.length ? "O que mais trava a venda agora. Nada é enviado sozinho." : "Nenhuma ação urgente agora."}</p>
      {steps.length > 0 && (
        <ol className="stagger-list mt-4 space-y-5">
          {steps.map((s, i) => (
            <li key={s.id} className="flex gap-3.5">
              <span aria-hidden className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-navy-950 text-sm font-semibold text-white">{i + 1}</span>
              <div className="min-w-0 flex-1">
                <h3 className="break-words pt-1 font-medium leading-snug text-navy-950">{s.title}</h3>
                <p className="mt-0.5 break-words text-sm text-neutral-700">{s.text}</p>
                {s.button && <ButtonLink href={s.button.href} size="sm" variant={i ? "outline" : "primary"} className="mt-2.5 max-w-full"><span className="truncate">{s.button.label}</span></ButtonLink>}
              </div>
            </li>
          ))}
        </ol>
      )}
    </Card>
  );
}

/** Indicador. Sem dado, mostra um traço e a nota diz o que falta. */
export function Kpi({ label, value, format, text, note, alert }: { label: string; value?: number | null; format?: (n: number) => string; /** no lugar do número */ text?: string | null; note: string; alert?: boolean }) {
  const none = text === undefined ? value === null || value === undefined : !text;
  return (
    <Card className="flex h-full flex-col p-4 sm:p-5">
      <dt className="text-sm leading-snug text-neutral-600">{label}</dt>
      <dd className={cn("mt-1 font-semibold tabular-nums tracking-tight", text ? "text-xl leading-8" : "text-2xl", alert ? "text-red-700" : "text-navy-950")}>{none ? <span className="text-neutral-500"><span aria-hidden>–</span><span className="sr-only">sem dado</span></span> : text ?? <RollingNumber value={value!} format={format} />}</dd>
      <dd className="mt-0.5 text-xs leading-snug text-neutral-600">{note}</dd>
    </Card>
  );
}
export const Grid = ({ children }: { children: React.ReactNode }) => <dl className="stagger-list grid grid-cols-2 gap-3 lg:grid-cols-4">{children}</dl>;

/** Conferências: as que acharam algo abrem com a lista; as demais ficam numa linha. */
export function Audit({ checks }: { checks: Check[] }) {
  const found = checks.filter((c) => c.count), fine = checks.filter((c) => !c.count);
  return (
    <Card className="p-5 sm:p-6">
      <h2 className="font-semibold text-navy-950">Auditoria</h2>
      <p className="text-sm text-neutral-600">{found.length ? `${found.length} de ${checks.length} conferências acharam algo.` : `As ${checks.length} conferências estão em ordem.`}</p>
      {found.length > 0 && (
        <ul className="mt-4 space-y-5">
          {found.map((c) => (
            <li key={c.id}>
              <p className="flex flex-wrap items-center gap-2"><span className="font-medium text-navy-950">{c.title}</span><Badge tone={c.kind === "sync" ? "red" : "amber"}>{c.kind === "sync" ? "Dessincronizado" : "Atenção"}</Badge></p>
              <p className="mt-1 text-sm text-neutral-700">{c.id !== "approval" && <strong className="font-semibold tabular-nums text-navy-950">{c.count.toLocaleString("pt-BR")}. </strong>}{c.text}</p>
              {(c.links.length > 0 || c.more) && (
                <ul className="mt-1.5 divide-y divide-neutral-100 text-sm">
                  {[...c.links, ...(c.more && (c.count > c.links.length || !c.links.length) ? [c.more] : [])].map((l) => (
                    <li key={l.href + l.label}><Link href={l.href} className="group flex min-h-11 items-center gap-2 py-2 font-medium text-accent-700"><span className="min-w-0 flex-1 break-words group-hover:underline">{l.label}</span><ArrowRight aria-hidden className="h-4 w-4 shrink-0" /></Link></li>
                  ))}
                  {!c.more && c.count > c.links.length && c.links.length > 0 && <li className="py-2 text-xs text-neutral-600">E mais {(c.count - c.links.length).toLocaleString("pt-BR")}.</li>}
                </ul>
              )}
            </li>
          ))}
        </ul>
      )}
      {fine.length > 0 && (
        <ul className={cn("space-y-2 text-sm text-neutral-700", found.length ? "mt-5 border-t border-neutral-100 pt-4" : "mt-4")}>
          {fine.map((c) => {
            // Conferência que ainda não pode rodar não ganha o visto.
            const off = /^(Defina|Ainda)/.test(c.fine), Icon = off ? Info : Tick;
            return <li key={c.id} className="flex gap-2.5"><Icon aria-hidden className={cn("mt-0.5 h-4 w-4 shrink-0", off ? "text-neutral-500" : "text-accent-700")} />{c.fine}</li>;
          })}
        </ul>
      )}
    </Card>
  );
}

export const CLASS_TEXT: Record<AbcClass, string> = { A: "Classe A, os campeões", B: "Classe B", C: "Classe C" };
export const ClassBadge = ({ value }: { value: AbcClass }) => <Badge tone={value === "A" ? "blue" : "neutral"}><span className="sr-only">Classe </span>{value}</Badge>;
