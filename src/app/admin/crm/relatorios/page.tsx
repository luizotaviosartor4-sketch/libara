import type { Metadata } from "next";
import Link from "next/link";
import { Card } from "@/components/ui";
import { DemoToggle, PageHeader, SectionTitle, Stat, Table } from "@/components/crm/ui";
import { can, requireStaff } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { companyName } from "@/lib/crm/labels";
import { wantsDemo } from "@/lib/crm/server";
import { formatBRL, formatDate } from "@/lib/utils/format";
import { rows } from "@/lib/crm/format";

export const metadata: Metadata = { title: "CRM — relatórios" };

type Perf = { kind: string; person_id: string; name: string; companies: number; deals_open: number; pipeline_value: number | null; won_count: number; won_value: number | null; lost_count: number; conversion: number | null; tasks_open: number | null; tasks_overdue: number | null };

const EXPORTS: [string, string][] = [
  ["empresas", "Lojistas e fornecedores"], ["contatos", "Contatos"], ["diagnosticos", "Diagnósticos"], ["mercadorias", "Mercadorias"],
  ["procurados", "Procurados"], ["oportunidades", "Oportunidades"], ["negocios", "Negócios"], ["atividades", "Atividades"],
  ["tarefas", "Tarefas"], ["representantes", "Representantes"], ["comissoes", "Comissões"], ["equipe", "Equipe"], ["indicadores", "Indicadores"], ["medicoes", "Medições"],
];

export default async function ReportsPage({ searchParams }: { searchParams: Promise<{ de?: string; ate?: string; demo?: string }> }) {
  const session = await requireStaff("crm.read");
  const sp = await searchParams;
  const demo = wantsDemo(sp);
  const iso = (v?: string) => (v && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null);
  const de = iso(sp.de) ?? new Date(Date.now() - 90 * 86400000).toISOString().slice(0, 10);
  const ate = iso(sp.ate) ?? new Date().toISOString().slice(0, 10);
  const supabase = await createClient();
  let wonQ = supabase.from("crm_deals").select("id, title, value, expected_margin, closed_at, created_at, buyer:crm_companies!crm_deals_buyer_company_id_fkey(legal_name, trade_name), seller:crm_companies!crm_deals_seller_company_id_fkey(legal_name, trade_name)")
    .eq("stage", "won").gte("closed_at", `${de}T00:00:00-03:00`).lte("closed_at", `${ate}T23:59:59-03:00`).order("closed_at", { ascending: false }).limit(200);
  let lostQ = supabase.from("crm_deals").select("id, title, value, lost_reason, closed_at")
    .eq("stage", "lost").gte("closed_at", `${de}T00:00:00-03:00`).lte("closed_at", `${ate}T23:59:59-03:00`).order("closed_at", { ascending: false }).limit(200);
  if (!demo) { wonQ = wonQ.eq("is_demo", false); lostQ = lostQ.eq("is_demo", false); }
  const [{ data: dash }, { data: perf }, { data: won }, { data: lost }] = await Promise.all([
    supabase.rpc("crm_dashboard", { p_include_demo: demo, p_from: de, p_to: ate }),
    supabase.rpc("crm_performance", { p_include_demo: demo, p_from: de, p_to: ate }),
    wonQ, lostQ,
  ]);
  const d = (dash ?? {}) as Record<string, number | null>;
  const people = (perf ?? []) as Perf[];
  const closed = (d.won_count_period ?? 0) + (d.lost_count_period ?? 0);
  const conversion = closed ? Math.round(((d.won_count_period ?? 0) / closed) * 1000) / 10 : null;
  const ticket = d.won_count_period ? Number(d.won_value_period ?? 0) / Number(d.won_count_period) : null;
  const exportable = can(session, "crm.export");

  return (
    <div className="space-y-8">
      <PageHeader
        title="Relatórios comerciais"
        description={`De ${formatDate(de)} a ${formatDate(ate)}. Escolha o período e exporte os dados quando precisar.`}
        actions={<DemoToggle path="/admin/crm/relatorios" params={{ de, ate }} on={demo} />}
      />
      <form className="flex flex-wrap items-end gap-2">
        {demo && <input type="hidden" name="demo" value="1" />}
        <label className="text-sm text-neutral-600">De<input type="date" name="de" defaultValue={de} className="ml-2 h-10 rounded-lg border border-neutral-300 px-2" /></label>
        <label className="text-sm text-neutral-600">Até<input type="date" name="ate" defaultValue={ate} className="ml-2 h-10 rounded-lg border border-neutral-300 px-2" /></label>
        <button className="h-10 rounded-lg bg-navy-900 px-4 text-sm font-medium text-white hover:bg-navy-800">Aplicar</button>
      </form>

      <section className="space-y-3">
        <SectionTitle>Indicadores de desempenho do período</SectionTitle>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Stat label="Negócios ganhos" value={d.won_count_period} hint={d.won_value_period ? formatBRL(d.won_value_period) : undefined} />
          <Stat label="Taxa de conversão" value={conversion === null ? null : `${String(conversion).replace(".", ",")}%`} hint="Ganhos ÷ (ganhos + perdidos) fechados no período" />
          <Stat label="Ticket médio ganho" value={ticket === null ? null : formatBRL(ticket)} />
          <Stat label="Margem dos ganhos" value={d.won_margin_period ? formatBRL(d.won_margin_period) : null} hint="Soma da margem esperada informada" />
          <Stat label="Ciclo médio" value={d.avg_cycle_days === null || d.avg_cycle_days === undefined ? null : `${String(d.avg_cycle_days).replace(".", ",")} dias`} hint="Da criação ao ganho" />
          <Stat label="Atividades registradas" value={d.activities_period} />
          <Stat label="Empresas novas" value={d.companies_new_period} />
          <Stat label="Negócios perdidos" value={d.lost_count_period} />
        </div>
      </section>

      <section className="space-y-3">
        <SectionTitle>Desempenho por pessoa</SectionTitle>
        <Table head={["Pessoa", "Tipo", "Empresas", "Pipeline aberto", "Ganhos", "Perdidos", "Conversão", "Tarefas atrasadas"]} empty={!people.length}>
          {people.map((p) => (
            <tr key={`${p.kind}-${p.person_id}`} className="hover:bg-neutral-50">
              <td className="px-4 py-3 font-medium text-navy-950">{p.name}</td>
              <td className="px-4 py-3 text-neutral-700">{p.kind === "member" ? "Sócio/equipe" : "Representante"}</td>
              <td className="px-4 py-3 tabular-nums text-neutral-700">{p.companies}</td>
              <td className="px-4 py-3 tabular-nums text-neutral-700">{p.deals_open} · {formatBRL(p.pipeline_value ?? 0)}</td>
              <td className="px-4 py-3 tabular-nums text-neutral-700">{p.won_count} · {formatBRL(p.won_value ?? 0)}</td>
              <td className="px-4 py-3 tabular-nums text-neutral-700">{p.lost_count}</td>
              <td className="px-4 py-3 tabular-nums text-neutral-700">{p.conversion === null ? "—" : `${String(p.conversion).replace(".", ",")}%`}</td>
              <td className="px-4 py-3 tabular-nums text-neutral-700">{p.tasks_overdue ?? "—"}</td>
            </tr>
          ))}
        </Table>
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="space-y-3">
          <SectionTitle>Negócios ganhos</SectionTitle>
          <Card className="divide-y divide-neutral-100">
            {!won?.length && <p className="p-4 text-sm text-neutral-500">Nenhum negócio ganho no período.</p>}
            {rows(won).map((w: { id: string; title: string; value: number | null; expected_margin: number | null; closed_at: string; seller: { legal_name: string; trade_name: string | null } | null; buyer: { legal_name: string; trade_name: string | null } | null }) => (
              <Link key={w.id} href={`/admin/crm/pipeline/${w.id}`} className="flex items-center justify-between gap-3 p-3 text-sm hover:bg-neutral-50">
                <div className="min-w-0"><p className="truncate font-medium text-navy-950">{w.title}</p>
                  <p className="text-xs text-neutral-500">{w.seller ? companyName(w.seller) : "—"} → {w.buyer ? companyName(w.buyer) : "—"} · {formatDate(w.closed_at)}</p></div>
                <span className="shrink-0 tabular-nums text-neutral-700">{formatBRL(w.value)}</span>
              </Link>
            ))}
          </Card>
        </section>
        <section className="space-y-3">
          <SectionTitle>Motivos de perda</SectionTitle>
          <Card className="divide-y divide-neutral-100">
            {!lost?.length && <p className="p-4 text-sm text-neutral-500">Nenhum negócio perdido no período.</p>}
            {lost?.map((l: { id: string; title: string; value: number | null; lost_reason: string | null; closed_at: string }) => (
              <Link key={l.id} href={`/admin/crm/pipeline/${l.id}`} className="block p-3 text-sm hover:bg-neutral-50">
                <p className="font-medium text-navy-950">{l.title} <span className="font-normal text-neutral-500">· {formatBRL(l.value)} · {formatDate(l.closed_at)}</span></p>
                <p className="text-xs text-neutral-600">{l.lost_reason}</p>
              </Link>
            ))}
          </Card>
        </section>
      </div>

      <section className="space-y-3">
        <SectionTitle>Exportar e fazer cópia de segurança</SectionTitle>
        {exportable ? (
          <Card className="space-y-4 p-4">
            <p className="text-sm text-neutral-600">Os arquivos CSV abrem no Excel (separados por ponto e vírgula). A cópia completa em JSON reúne todos os cadastros do CRM. {demo ? "Incluindo dados de demonstração." : "Sem os dados de demonstração."} Cada exportação fica registrada na auditoria.</p>
            <div className="flex flex-wrap gap-2">
              {EXPORTS.filter(([k]) => k !== "comissoes" || can(session, "crm.commissions")).map(([k, v]) => (
                <a key={k} href={`/admin/crm/exportar/${k}${demo ? "?demo=1" : ""}`} className="rounded-lg border border-neutral-300 bg-white px-3 py-1.5 text-sm text-neutral-700 hover:bg-neutral-50">{v} (CSV)</a>
              ))}
              <a href={`/admin/crm/exportar/backup${demo ? "?demo=1" : ""}`} className="rounded-lg bg-navy-950 px-3 py-1.5 text-sm font-medium text-white hover:bg-navy-800">Cópia completa (JSON)</a>
            </div>
          </Card>
        ) : <p className="text-sm text-neutral-500">Exportar exige a permissão de exportação do CRM.</p>}
      </section>
    </div>
  );
}
