import Link from "next/link";
import { ArrowRight, Check, X } from "lucide-react";
import { Badge, ButtonLink, Card } from "@/components/ui";
import { SITUATIONS, validityText, type Situation } from "@/lib/proposals";
import { createClient } from "@/lib/supabase/server";
import { cn, formatBRL, formatDate } from "@/lib/utils/format";

export const SituationBadge = ({ value }: { value: string | null }) => { const s = SITUATIONS[value as Situation]; return <Badge tone={s.tone}>{s.label}</Badge>; };

type Row = { id: string | null; number: string | null; situation: string | null; total: number | null; valid_until: string | null; closed_at: string | null; created_at: string | null };
export const whenText = (p: Pick<Row, "situation" | "valid_until" | "closed_at" | "created_at">) =>
  p.situation === "sent" || p.situation === "expired" ? validityText(p.valid_until) : p.closed_at ? `Encerrada em ${formatDate(p.closed_at)}` : `Criada em ${formatDate(p.created_at)}`;

/** Propostas da equipe e ofertas dos lojistas, sobre o fundo escuro do topo. */
export function DealTabs({ on, offers }: { on: "proposals" | "offers"; /** ofertas para responder */ offers: number }) {
  return (
    <nav aria-label="Negociações" className="mt-5 grid max-w-md grid-cols-2 gap-1.5 rounded-2xl bg-white/10 p-1.5">
      {([["proposals", "/admin/negociacoes", "Propostas"], ["offers", "/admin/negociacoes/ofertas", "Ofertas da loja"]] as const).map(([key, href, label]) => (
        <Link key={key} href={href} aria-current={on === key ? "page" : undefined}
          className={cn("flex h-11 items-center justify-center gap-2 rounded-xl px-2 text-sm font-medium transition active:scale-95", on === key ? "bg-white text-navy-950 shadow-sm" : "text-white hover:bg-white/10")}>
          {label}{key === "offers" && offers > 0 && <span className="grid h-5 min-w-5 place-items-center rounded-full bg-accent-500 px-1.5 text-xs font-semibold tabular-nums text-navy-950">{offers}<span className="sr-only"> para responder</span></span>}
        </Link>
      ))}
    </nav>
  );
}

/** Propostas de um lead ou cliente, na ficha dele. */
export async function ProposalsCard({ column, id, newHref }: { column: "lead_id" | "customer_id"; id: string; newHref: string | null }) {
  const supabase = await createClient();
  const { data, error } = await supabase.from("v_proposals").select("id, number, situation, total, valid_until, closed_at, created_at").eq(column, id).order("created_at", { ascending: false }).limit(20);
  if (error) throw new Error(error.message);
  if (!data.length && !newHref) return null;
  return (
    <Card className="p-5">
      <div className="flex items-center justify-between gap-3"><h2 className="font-semibold text-navy-950">Propostas</h2>{newHref && <ButtonLink href={newHref} variant="outline" size="sm">Nova proposta</ButtonLink>}</div>
      {data.length ? <ProposalRows rows={data} /> : <p className="py-3 text-sm text-neutral-600">Nenhuma proposta ainda.</p>}
    </Card>
  );
}
export function ProposalRows({ rows, current }: { rows: Row[]; current?: string }) {
  return (
    <ul className="mt-2 divide-y divide-neutral-100">
      {rows.map((p) => (
        <li key={p.id} className="animate-enter">
          <Link href={`/admin/negociacoes/${p.id}`} aria-current={p.id === current ? "page" : undefined} className="group flex items-center justify-between gap-3 py-3 text-sm">
            <span className="min-w-0"><span className="block font-medium text-navy-950 group-hover:underline">{p.number} · <span className="tabular-nums">{formatBRL(p.total)}</span></span><span className="text-neutral-600">{whenText(p)}</span></span>
            <span className="flex shrink-0 items-center gap-1.5"><SituationBadge value={p.situation} /><ArrowRight aria-hidden className="h-4 w-4 text-neutral-400 transition group-hover:translate-x-0.5" /></span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

/** Caminho da proposta. O trecho já percorrido se desenha ao abrir a tela. */
export function Path({ situation }: { situation: Situation }) {
  const step = situation === "draft" || situation === "pending" ? 0 : situation === "sent" || situation === "expired" ? 1 : 2;
  const refused = situation === "rejected";
  const labels = ["Montagem", "Com o cliente", refused ? "Recusada" : "Aceita"];
  return (
    <div className="relative mt-6 max-w-md">
      <span aria-hidden className="absolute inset-x-3 top-[0.6875rem] h-0.5 rounded bg-white/15"><span className="animate-grow-x block h-full origin-left rounded bg-accent-500" style={{ width: `${step * 50}%` }} /></span>
      <ol aria-label="Andamento" className="relative flex">
      {labels.map((label, i) => (
        <li key={label} aria-current={i === step ? "step" : undefined} className={cn("relative flex-1 text-xs", i === 1 ? "text-center" : i === 2 ? "text-right" : "", i <= step ? "font-medium text-white" : "text-navy-200")}>
          <span aria-hidden className={cn("relative mb-1.5 grid h-6 w-6 place-items-center rounded-full text-navy-950", i === 1 && "mx-auto", i === 2 && "ml-auto",
            i < step || (i === step && step === 2) ? cn("animate-pop", refused && i === 2 ? "bg-red-400" : "bg-accent-500") : i === step ? "bg-white" : "bg-navy-700")}>
            {i === 2 && refused ? <X className="h-3.5 w-3.5" strokeWidth={3} /> : (i < step || (i === step && step === 2)) ? <Check className="h-3.5 w-3.5" strokeWidth={3} /> : i === step && <span className="h-2 w-2 rounded-full bg-accent-600" />}
          </span>
          {label}
        </li>
      ))}
      </ol>
    </div>
  );
}
