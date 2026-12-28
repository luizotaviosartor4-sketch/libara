import type { Metadata } from "next";
import Link from "next/link";
import { Alert, Badge, ButtonLink, Card } from "@/components/ui";
import { PageHeader } from "@/components/ui/page-header";
import { can, requireStaff } from "@/lib/auth/session";
import { EVIDENCE, LOT_STATUS, lotQty, type Evidence, type LotStatus } from "@/lib/lots";
import { byFit, matchBuyer } from "@/lib/match/match";
import { createClient } from "@/lib/supabase/server";
import { formatBRL } from "@/lib/utils/format";
import { buyerTarget } from "../buyer-target";
import { asBuyer, INSIGHT_COLUMNS, loadInsights } from "../insights";
import { FIT_NOTE, MatchItem, ScoreBadge } from "../match-parts";

export const metadata: Metadata = { title: "Lotes que combinam" };
const MAX_LOTS = 200;

export default async function LotsForBuyerPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const session = await requireStaff("lots.read");
  const supabase = await createClient();
  const t = await buyerTarget(supabase, await searchParams);
  const { data, count, error } = await supabase.from("v_lots").select(`${INSIGHT_COLUMNS}, number, title, unit, city, status`, { count: "exact" }).eq("status", "published").filter("blockers", "eq", "{}").order("status_at", { ascending: false }).limit(MAX_LOTS);
  if (error) throw new Error(error.message);
  const insights = t.profile ? await loadInsights(supabase, data) : null;
  const rows = t.profile && insights ? data.map((lot) => ({ lot, insight: insights.get(lot.id!)!, match: matchBuyer(insights.get(lot.id!)!.offer, asBuyer(t.profile!)) }))
    // Aderência, depois o que sobra, a nota do lote e a entrega.
    .sort((a, b) => byFit(a.match, b.match) || (b.insight.offer.contributionPct ?? -1) - (a.insight.offer.contributionPct ?? -1) || (b.insight.score.score ?? -1) - (a.insight.score.score ?? -1)) : [];
  const fits = rows.filter((r) => !r.match.blocked.length), out = rows.filter((r) => r.match.blocked.length);
  const Item = ({ r: { lot, insight, match } }: { r: (typeof rows)[number] }) => (
    <MatchItem title={lot.title!} href={`/admin/lotes/${lot.id}`} link="Abrir o lote" match={match}
      note={[lot.number, lotQty(lot.quantity, lot.unit!), lot.asking_price !== null && `${formatBRL(lot.asking_price)} cada`, [lot.city, lot.state].filter(Boolean).join(" / ")].filter(Boolean).join(" · ")}
      badge={<><Badge tone={LOT_STATUS[lot.status as LotStatus].tone}>{LOT_STATUS[lot.status as LotStatus].label}</Badge><Badge tone={EVIDENCE[lot.evidence as Evidence].tone}>{EVIDENCE[lot.evidence as Evidence].label}</Badge><ScoreBadge score={insight.score} /></>} />
  );
  const edit = can(session, "crm.write") && `/admin/lotes/perfil?${t.query}`;
  return (
    <div className="space-y-6 lg:max-w-4xl">
      <Link href={t.back} className="back-link">Voltar para a loja</Link>
      <PageHeader title="Lotes que combinam" description={t.name} />
      {!t.profile ? (
        <Card className="p-5"><p className="text-sm text-neutral-600">Falta contar o que esta loja procura.</p>{edit && <ButtonLink href={edit} className="mt-4">Preencher perfil</ButtonLink>}</Card>
      ) : (
        <>
          {!t.profile.available && <Alert tone="warning">Esta loja não recebe oferta agora: está pausada, perdida ou bloqueada.</Alert>}
          <Card className="p-5">
            <div className="flex items-start justify-between gap-3">
              <h2 className="font-semibold text-navy-950">{fits.length ? `${fits.length} ${fits.length === 1 ? "lote pode" : "lotes podem"} servir` : data.length ? "Nenhum lote serve hoje" : "Nenhum lote publicado"}</h2>
              {edit && <ButtonLink href={edit} variant="outline" size="sm">Editar perfil</ButtonLink>}
            </div>
            {fits.length ? <ul className="stagger-list mt-1 divide-y divide-neutral-100">{fits.map((r) => <Item key={r.lot.id} r={r} />)}</ul>
              : <p className="mt-1 text-sm text-neutral-600">{data.length ? "Veja abaixo o que impede cada um." : "Só entram aqui os lotes publicados e com o estoque confirmado."}</p>}
            <p className="mt-2 border-t border-neutral-100 pt-3 text-xs leading-relaxed text-neutral-600">{FIT_NOTE}{(count ?? 0) > MAX_LOTS && ` Comparados os ${MAX_LOTS} lotes mais recentes de ${count}.`}</p>
          </Card>
          {out.length > 0 && (
            <details className="group"><summary className="min-h-10 cursor-pointer py-2 text-sm font-medium text-neutral-800">Não servem para esta loja ({out.length})</summary>
              <Card className="px-5 py-1"><ul className="divide-y divide-neutral-100">{out.map((r) => <Item key={r.lot.id} r={r} />)}</ul></Card></details>
          )}
        </>
      )}
    </div>
  );
}
