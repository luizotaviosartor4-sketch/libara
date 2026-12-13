import type { Metadata } from "next";
import Link from "next/link";
import { Alert, Badge, Card } from "@/components/ui";
import { MatchReview, RefreshMatchesForm } from "@/components/crm/forms";
import { DemoBadge, DemoToggle, EmptyState, FilterTabs, PageHeader } from "@/components/crm/ui";
import { can, requireStaff } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { MATCH_STATUS, companyName, formatNumber, label, scoreTone } from "@/lib/crm/labels";
import { loadRefOptions, wantsDemo } from "@/lib/crm/server";
import { formatBRL, formatDateTime } from "@/lib/utils/format";

export const metadata: Metadata = { title: "CRM — oportunidades" };

type Company = { id: string; legal_name: string; trade_name: string | null; city: string | null; state: string | null };
type Row = {
  id: string; score: number; breakdown: Record<string, number>; reasons: string[]; warnings: string[]; status: string;
  matched_quantity: number | null; estimated_value: number | null; estimated_margin: number | null; discard_reason: string | null;
  deal_id: string | null; generated_at: string; is_demo: boolean;
  offer: { id: string; title: string; category: string; quantity: number; unit: string; unit_price: number | null; is_stagnant: boolean; company: Company };
  demand: { id: string; title: string; category: string; quantity: number; unit: string; max_unit_price: number | null; needed_by: string | null; company: Company };
};

const PARTS: [string, string, number][] = [
  ["produto", "Produto", 40], ["preco", "Preço", 25], ["quantidade", "Quantidade", 15],
  ["localizacao", "Localização", 10], ["condicoes", "Condições", 5], ["parada", "Mercadoria parada", 5],
];

const TABS = [
  { key: "open", label: "A validar" },
  { key: "approved", label: "Viraram negócio" },
  { key: "discarded", label: "Descartadas" },
] as const;

export default async function MatchesPage({ searchParams }: { searchParams: Promise<{ status?: string; oferta?: string; procura?: string; demo?: string }> }) {
  const session = await requireStaff("crm.read");
  const sp = await searchParams;
  const demo = wantsDemo(sp);
  const tab = TABS.some((t) => t.key === sp.status) ? sp.status! : "open";
  const isId = (v?: string) => Boolean(v && /^[0-9a-f-]{36}$/i.test(v));

  const supabase = await createClient();
  const company = "id, legal_name, trade_name, city, state";
  let query = supabase.from("crm_matches")
    .select(`id, score, breakdown, reasons, warnings, status, matched_quantity, estimated_value, estimated_margin, discard_reason, deal_id, generated_at, is_demo,
      offer:crm_offers(id, title, category, quantity, unit, unit_price, is_stagnant, company:crm_companies(${company})),
      demand:crm_demands(id, title, category, quantity, unit, max_unit_price, needed_by, company:crm_companies(${company}))`)
    .order("score", { ascending: false }).limit(200);
  if (!demo) query = query.eq("is_demo", false);
  query = tab === "open" ? query.in("status", ["suggested", "validating"]) : query.eq("status", tab);
  if (isId(sp.oferta)) query = query.eq("offer_id", sp.oferta!);
  if (isId(sp.procura)) query = query.eq("demand_id", sp.procura!);
  const [{ data, error }, refs] = await Promise.all([query, loadRefOptions([
    { name: "o", label: "", type: "ref", ref: "team" }, { name: "r", label: "", type: "ref", ref: "representatives" },
  ])]);
  const rows = (data ?? []) as unknown as Row[];
  const write = can(session, "crm.write");
  const tabHref = (k: string) => `/admin/crm/oportunidades?status=${k}${demo ? "&demo=1" : ""}`;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Oportunidades de negócio"
        description="O sistema cruza cada mercadoria disponível com cada procura em aberto e dá uma nota de 0 a 100, explicando o porquê."
        actions={<DemoToggle path="/admin/crm/oportunidades" params={{ status: sp.status, oferta: sp.oferta, procura: sp.procura }} on={demo} />}
      />
      <Alert tone="warning" title="Sugestão não é negócio fechado">
        A nota mede o quanto oferta e procura combinam pelos dados cadastrados (produto, preço, quantidade, local e condições). Toda oportunidade precisa ser validada com as duas partes antes de virar negócio.
      </Alert>
      {write && <Card className="p-4"><RefreshMatchesForm /></Card>}
      <FilterTabs active={tab} items={TABS.map((t) => ({ key: t.key, label: t.label, href: tabHref(t.key) }))} />
      {(isId(sp.oferta) || isId(sp.procura)) && (
        <p className="text-sm text-neutral-600">Filtrando por uma {sp.oferta ? "mercadoria" : "procura"}. <Link className="underline" href={tabHref(tab)}>Ver todas</Link></p>
      )}
      {error && <Alert tone="error">Não foi possível carregar as oportunidades.</Alert>}
      {!error && rows.length === 0 && (
        <EmptyState title="Nenhuma oportunidade aqui">
          {tab === "open" ? "Cadastre mercadorias e procuras e clique em “Recalcular oportunidades”. Só aparecem pares com nota acima da mínima." : "Nada nesta situação."}
        </EmptyState>
      )}
      <div className="space-y-4">
        {rows.map((m) => (
          <Card key={m.id} className="p-5">
            <div id={`m-${m.id}`} className="flex flex-col gap-4 lg:flex-row">
              <div className="flex shrink-0 flex-row items-center gap-3 lg:w-40 lg:flex-col lg:items-start">
                <span className={`rounded-xl px-3 py-2 text-2xl font-semibold tabular-nums ${m.score >= 75 ? "bg-emerald-50 text-emerald-800" : m.score >= 55 ? "bg-amber-50 text-amber-900" : "bg-neutral-100 text-neutral-700"}`}>{m.score}</span>
                <div className="space-y-1">
                  <Badge tone={m.status === "validating" ? "amber" : m.status === "approved" ? "green" : scoreTone(m.score) === "neutral" ? "neutral" : "blue"}>{label(MATCH_STATUS, m.status)}</Badge>{" "}
                  <DemoBadge show={m.is_demo} />
                  <p className="text-xs text-neutral-500">Calculada em {formatDateTime(m.generated_at)}</p>
                </div>
              </div>
              <div className="min-w-0 flex-1 space-y-4">
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="rounded-lg border border-neutral-200 p-3 text-sm">
                    <p className="text-xs font-medium uppercase tracking-wide text-neutral-500">Oferta {m.offer.is_stagnant && <Badge tone="amber">Parada</Badge>}</p>
                    <p className="mt-1 font-medium text-navy-950">{m.offer.title}</p>
                    <p className="text-xs text-neutral-600"><Link className="hover:underline" href={`/admin/crm/empresas/${m.offer.company.id}`}>{companyName(m.offer.company)}</Link>{m.offer.company.city ? ` · ${m.offer.company.city}/${m.offer.company.state}` : ""}</p>
                    <p className="mt-1 text-xs text-neutral-600">{formatNumber(m.offer.quantity)} {m.offer.unit} a {formatBRL(m.offer.unit_price)}/un. · {m.offer.category}</p>
                  </div>
                  <div className="rounded-lg border border-neutral-200 p-3 text-sm">
                    <p className="text-xs font-medium uppercase tracking-wide text-neutral-500">Procura</p>
                    <p className="mt-1 font-medium text-navy-950">{m.demand.title}</p>
                    <p className="text-xs text-neutral-600"><Link className="hover:underline" href={`/admin/crm/empresas/${m.demand.company.id}`}>{companyName(m.demand.company)}</Link>{m.demand.company.city ? ` · ${m.demand.company.city}/${m.demand.company.state}` : ""}</p>
                    <p className="mt-1 text-xs text-neutral-600">{formatNumber(m.demand.quantity)} {m.demand.unit}{m.demand.max_unit_price !== null ? ` até ${formatBRL(m.demand.max_unit_price)}/un.` : ""} · {m.demand.category}</p>
                  </div>
                </div>
                <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
                  {PARTS.map(([k, name, max]) => {
                    const v = Number(m.breakdown?.[k] ?? 0);
                    return (
                      <div key={k} title={`${name}: ${v} de ${max}`}>
                        <div className="h-1.5 overflow-hidden rounded-full bg-neutral-100"><div className="h-full rounded-full bg-accent-500" style={{ width: `${Math.max(0, Math.min(100, (v / max) * 100))}%` }} /></div>
                        <p className="mt-1 text-[11px] text-neutral-500">{name} {v}/{max}</p>
                      </div>
                    );
                  })}
                </div>
                <div className="grid gap-3 text-sm sm:grid-cols-2">
                  {m.reasons.length > 0 && (
                    <div><p className="text-xs font-medium text-emerald-800">Por que combina</p>
                      <ul className="mt-1 list-disc space-y-0.5 pl-4 text-neutral-700">{m.reasons.map((r, i) => <li key={i}>{r}</li>)}</ul></div>
                  )}
                  {m.warnings.length > 0 && (
                    <div><p className="text-xs font-medium text-amber-800">Pontos a confirmar</p>
                      <ul className="mt-1 list-disc space-y-0.5 pl-4 text-neutral-700">{m.warnings.map((r, i) => <li key={i}>{r}</li>)}</ul></div>
                  )}
                </div>
                <div className="flex flex-wrap items-end justify-between gap-3 border-t border-neutral-100 pt-3">
                  <p className="text-sm text-neutral-700">
                    Estimativa: {m.matched_quantity !== null ? `${formatNumber(m.matched_quantity)} ${m.offer.unit}` : "—"} · valor {formatBRL(m.estimated_value)}
                    {m.estimated_margin !== null && <> · margem potencial {formatBRL(m.estimated_margin)} <span className="text-xs text-neutral-500">(diferença entre o preço pedido e o que o comprador aceita)</span></>}
                    {m.discard_reason && <span className="block text-xs text-neutral-500">Descartada: {m.discard_reason}</span>}
                    {m.deal_id && <Link className="block text-xs text-accent-700 underline" href={`/admin/crm/pipeline/${m.deal_id}`}>Ver o negócio</Link>}
                  </p>
                  {write && <MatchReview id={m.id} status={m.status} team={refs.team ?? []} reps={refs.representatives ?? []} />}
                </div>
              </div>
            </div>
          </Card>
        ))}
      </div>
    </div>
  );
}
