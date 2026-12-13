import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Badge, ButtonLink, Card } from "@/components/ui";
import { CommissionActions, MoveDealForm } from "@/components/crm/forms";
import { History } from "@/components/crm/history";
import { DemoBadge, ErrorFromQuery, KeyValues, PageHeader, SectionTitle } from "@/components/crm/ui";
import { can, requireStaff } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { ACTIVITY_TYPE, COMMISSION_BASE, COMMISSION_STATUS, DEAL_STAGE, companyName, label, stageTone } from "@/lib/crm/labels";
import { formatBRL, formatDate, formatDateTime } from "@/lib/utils/format";
import { rows } from "@/lib/crm/format";

export const metadata: Metadata = { title: "CRM — negócio" };

export default async function DealPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ erro?: string }> }) {
  const session = await requireStaff("crm.read");
  const { id } = await params;
  const { erro } = await searchParams;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const supabase = await createClient();
  const seeCommissions = can(session, "crm.commissions");

  const [{ data: d }, acts, match, commissions] = await Promise.all([
    supabase.from("crm_deals").select("*, buyer:crm_companies!crm_deals_buyer_company_id_fkey(id, legal_name, trade_name), seller:crm_companies!crm_deals_seller_company_id_fkey(id, legal_name, trade_name), owner:crm_team_members(name), representative:crm_representatives(name, commission_rate, commission_base)").eq("id", id).maybeSingle(),
    supabase.from("crm_activities").select("id, type, description, outcome, occurred_at, author:profiles(full_name)").eq("deal_id", id).order("occurred_at", { ascending: false }).limit(50),
    supabase.from("crm_matches").select("id, score, reasons, warnings").eq("deal_id", id).maybeSingle(),
    seeCommissions ? supabase.from("crm_commissions").select("id, base, base_amount, rate, amount, status, approved_at, paid_at, representative:crm_representatives(name)").eq("deal_id", id) : Promise.resolve({ data: null }),
  ]);
  if (!d) notFound();
  const write = can(session, "crm.write");
  const back = encodeURIComponent(`/admin/crm/pipeline/${id}`);

  return (
    <div className="space-y-8">
      <ErrorFromQuery message={erro} />
      <PageHeader
        title={d.title}
        description={`${d.seller ? companyName(d.seller) : "—"} vende para ${d.buyer ? companyName(d.buyer) : "—"}`}
        actions={<>
          <DemoBadge show={d.is_demo} />
          <Badge tone={stageTone(d.stage)}>{label(DEAL_STAGE, d.stage)}</Badge>
          {write && <ButtonLink href={`/admin/crm/editar/negocio/${id}`} size="sm" variant="outline">Editar</ButtonLink>}
          {write && <ButtonLink href={`/admin/crm/editar/atividade/novo?deal_id=${id}&company_id=${d.buyer_company_id ?? d.seller_company_id ?? ""}&voltar=${back}`} size="sm">Registrar atividade</ButtonLink>}
        </>}
      />
      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="p-5 lg:col-span-2">
          <KeyValues items={[
            ["Vendedor", d.seller ? <Link className="text-accent-700 hover:underline" href={`/admin/crm/empresas/${d.seller.id}`}>{companyName(d.seller)}</Link> : null],
            ["Comprador", d.buyer ? <Link className="text-accent-700 hover:underline" href={`/admin/crm/empresas/${d.buyer.id}`}>{companyName(d.buyer)}</Link> : null],
            ["Valor", formatBRL(d.value)],
            ["Margem esperada", d.expected_margin !== null ? formatBRL(d.expected_margin) : null],
            ["Probabilidade", d.probability !== null ? `${d.probability}%` : null],
            ["Previsão de fechamento", formatDate(d.expected_close_date)],
            ["Responsável", d.owner?.name],
            ["Representante", d.representative ? `${d.representative.name} (${d.commission_rate ?? d.representative.commission_rate}% ${d.representative.commission_base === "margin" ? "sobre a margem" : "sobre o valor"})` : null],
            ["Na etapa desde", formatDateTime(d.stage_changed_at)],
            ["Fechado em", d.closed_at ? formatDateTime(d.closed_at) : null],
            ["Motivo da perda", d.lost_reason],
            ["Criado em", formatDate(d.created_at)],
          ]} />
          {d.notes && <p className="mt-4 whitespace-pre-line border-t border-neutral-100 pt-4 text-sm text-neutral-700">{d.notes}</p>}
        </Card>
        <div className="space-y-4">
          {write && (
            <Card className="p-4">
              <p className="mb-2 text-sm font-medium text-navy-950">Mudar etapa</p>
              <MoveDealForm id={d.id} stage={d.stage} />
            </Card>
          )}
          {match.data && (
            <Card className="p-4 text-sm">
              <p className="font-medium text-navy-950">Veio de uma oportunidade (nota {match.data.score})</p>
              <ul className="mt-2 list-disc space-y-0.5 pl-4 text-xs text-neutral-700">{match.data.reasons.slice(0, 4).map((r: string, i: number) => <li key={i}>{r}</li>)}</ul>
              {match.data.warnings.length > 0 && <p className="mt-2 text-xs text-amber-800">A confirmar: {match.data.warnings.join("; ")}</p>}
            </Card>
          )}
          {seeCommissions && (
            <Card className="p-4 text-sm">
              <p className="font-medium text-navy-950">Comissão</p>
              {!commissions.data?.length && <p className="mt-1 text-xs text-neutral-500">É gerada quando o negócio é marcado como ganho e tem representante.</p>}
              {rows(commissions.data).map((c: { id: string; base: string; base_amount: number; rate: number; amount: number; status: string; representative: { name: string } | null }) => (
                <div key={c.id} className="mt-2 space-y-1">
                  <p>{c.representative?.name}: <span className="font-semibold">{formatBRL(c.amount)}</span> <Badge tone={c.status === "paid" ? "green" : c.status === "cancelled" ? "neutral" : "amber"}>{label(COMMISSION_STATUS, c.status)}</Badge></p>
                  <p className="text-xs text-neutral-500">{c.rate}% {label(COMMISSION_BASE, c.base).toLowerCase()} ({formatBRL(c.base_amount)})</p>
                  <CommissionActions id={c.id} status={c.status} />
                </div>
              ))}
            </Card>
          )}
        </div>
      </div>
      <div className="grid gap-6 lg:grid-cols-2">
        <section className="space-y-3">
          <SectionTitle>Atividades e mudanças de etapa</SectionTitle>
          <Card className="divide-y divide-neutral-100">
            {!acts.data?.length && <p className="p-4 text-sm text-neutral-500">Nenhuma atividade registrada.</p>}
            {rows(acts.data).map((a: { id: string; type: string; description: string; outcome: string | null; occurred_at: string; author: { full_name: string } | null }) => (
              <div key={a.id} className="p-4 text-sm">
                <p className="text-xs text-neutral-500">{label(ACTIVITY_TYPE, a.type)} · {formatDateTime(a.occurred_at)}{a.author?.full_name ? ` · ${a.author.full_name}` : ""}</p>
                <p className="mt-1 whitespace-pre-line text-neutral-800">{a.description}</p>
                {a.outcome && <p className="mt-1 text-xs text-neutral-600">Resultado: {a.outcome}</p>}
              </div>
            ))}
          </Card>
        </section>
        <section className="space-y-3">
          <SectionTitle>Histórico de alterações</SectionTitle>
          <History table="crm_deals" id={id} />
        </section>
      </div>
    </div>
  );
}
