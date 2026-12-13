import type { Metadata } from "next";
import Link from "next/link";
import { ButtonLink, Card } from "@/components/ui";
import { MoveDealForm } from "@/components/crm/forms";
import { DemoBadge, DemoToggle, PageHeader } from "@/components/crm/ui";
import { can, requireStaff } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { DEAL_STAGE, companyName } from "@/lib/crm/labels";
import { wantsDemo } from "@/lib/crm/server";
import { cn, formatBRL, formatDate } from "@/lib/utils/format";

export const metadata: Metadata = { title: "CRM — pipeline" };

type Deal = {
  id: string; title: string; stage: string; value: number | null; probability: number | null; expected_close_date: string | null;
  stage_changed_at: string; closed_at: string | null; is_demo: boolean;
  buyer: { legal_name: string; trade_name: string | null } | null; seller: { legal_name: string; trade_name: string | null } | null;
  owner: { name: string } | null;
};

const STAGES = ["prospecting", "qualification", "proposal", "negotiation", "won", "lost"] as const;

export default async function PipelinePage({ searchParams }: { searchParams: Promise<{ demo?: string; resp?: string }> }) {
  const session = await requireStaff("crm.read");
  const sp = await searchParams;
  const demo = wantsDemo(sp);
  const since = new Date(Date.now() - 90 * 86400000).toISOString();
  const supabase = await createClient();
  let query = supabase.from("crm_deals")
    .select("id, title, stage, value, probability, expected_close_date, stage_changed_at, closed_at, is_demo, buyer:crm_companies!crm_deals_buyer_company_id_fkey(legal_name, trade_name), seller:crm_companies!crm_deals_seller_company_id_fkey(legal_name, trade_name), owner:crm_team_members(name)")
    .or(`stage.not.in.(won,lost),closed_at.gte.${since}`)
    .order("stage_changed_at", { ascending: false }).limit(500);
  if (!demo) query = query.eq("is_demo", false);
  const { data, error } = await query;
  const deals = (data ?? []) as unknown as Deal[];
  const write = can(session, "crm.write");
  const now = Date.now();

  return (
    <div className="space-y-6">
      <PageHeader
        title="Pipeline de negócios"
        description="Negócios em andamento por etapa. Ganhos e perdidos mostram os últimos 90 dias. Ao marcar como ganho, a comissão do representante é gerada sozinha."
        actions={<>
          <DemoToggle path="/admin/crm/pipeline" params={{}} on={demo} />
          {write && <ButtonLink href="/admin/crm/editar/negocio/novo" size="sm">Novo negócio</ButtonLink>}
        </>}
      />
      {error && <p className="text-sm text-red-700">Não foi possível carregar os negócios.</p>}
      <div className="-mx-4 overflow-x-auto px-4 pb-2 sm:mx-0 sm:px-0">
        <div className="grid min-w-[1100px] grid-cols-6 gap-3">
          {STAGES.map((stage) => {
            const list = deals.filter((d) => d.stage === stage);
            const total = list.reduce((s, d) => s + Number(d.value ?? 0), 0);
            return (
              <div key={stage} className="flex flex-col gap-2">
                <div className={cn("rounded-lg px-3 py-2", stage === "won" ? "bg-emerald-50" : stage === "lost" ? "bg-neutral-100" : "bg-navy-950 text-white")}>
                  <p className="text-sm font-semibold">{DEAL_STAGE[stage]} <span className="font-normal opacity-70">({list.length})</span></p>
                  <p className="text-xs tabular-nums opacity-80">{formatBRL(total)}</p>
                </div>
                {list.length === 0 && <p className="px-1 text-xs text-neutral-400">Nenhum</p>}
                {list.map((d) => {
                  const days = Math.floor((now - new Date(d.stage_changed_at).getTime()) / 86400000);
                  return (
                    <Card key={d.id} className="space-y-2 p-3 text-sm">
                      <Link href={`/admin/crm/pipeline/${d.id}`} className="block font-medium leading-snug text-navy-950 hover:underline">{d.title}</Link>
                      <DemoBadge show={d.is_demo} />
                      <p className="text-xs text-neutral-600">{d.seller ? companyName(d.seller) : "—"} → {d.buyer ? companyName(d.buyer) : "—"}</p>
                      <p className="text-xs tabular-nums text-neutral-700">{formatBRL(d.value)}{d.probability !== null && stage !== "won" && stage !== "lost" ? ` · ${d.probability}%` : ""}</p>
                      <p className="text-[11px] text-neutral-500">
                        {d.owner?.name ?? "Sem responsável"} · {stage === "won" || stage === "lost" ? `fechado ${formatDate(d.closed_at)}` : `${days} dia(s) nesta etapa`}
                        {d.expected_close_date && stage !== "won" && stage !== "lost" ? ` · previsão ${formatDate(d.expected_close_date)}` : ""}
                      </p>
                      {write && <MoveDealForm id={d.id} stage={d.stage} />}
                    </Card>
                  );
                })}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
