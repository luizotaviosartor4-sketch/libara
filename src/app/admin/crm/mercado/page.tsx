import type { Metadata } from "next";
import { Alert } from "@/components/ui";
import { DemoToggle, PageHeader, SectionTitle, Table } from "@/components/crm/ui";
import { requireStaff } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { formatNumber } from "@/lib/crm/labels";
import { wantsDemo } from "@/lib/crm/server";
import { formatBRL } from "@/lib/utils/format";

export const metadata: Metadata = { title: "CRM — inteligência de mercado" };

type Cat = { category: string; offers: number; offer_qty: number | null; offer_value: number | null; stagnant_offers: number; stagnant_value: number | null;
  avg_ask_price: number | null; demands: number; demand_qty: number | null; avg_max_price: number | null; unmatched_demands: number; retailers_interested: number };
type St = { state: string; region: string; retailers: number; suppliers: number; offers: number; offer_value: number | null; demands: number; stagnant_value: number | null };

function reading(c: Cat): { text: string; tone: string } {
  if (c.demands > 0 && c.offers === 0) return { text: "Procura sem oferta: buscar fornecedor", tone: "text-red-700" };
  if (c.unmatched_demands > 0) return { text: `${c.unmatched_demands} procura(s) sem oferta compatível`, tone: "text-amber-700" };
  if (c.stagnant_offers > 0 && c.demands === 0) return { text: "Estoque parado sem comprador: prospectar lojistas", tone: "text-amber-700" };
  if (c.offers > 0 && c.demands === 0 && c.retailers_interested > 0) return { text: "Há interesse no diagnóstico: oferecer", tone: "text-emerald-700" };
  if (c.offers > 0 && c.demands > 0) return { text: "Oferta e procura presentes", tone: "text-emerald-700" };
  return { text: "Pouco dado ainda", tone: "text-neutral-500" };
}

export default async function MarketPage({ searchParams }: { searchParams: Promise<{ demo?: string }> }) {
  await requireStaff("crm.read");
  const sp = await searchParams;
  const demo = wantsDemo(sp);
  const supabase = await createClient();
  const [cats, states] = await Promise.all([
    supabase.rpc("crm_market_by_category", { p_include_demo: demo }),
    supabase.rpc("crm_market_by_state", { p_include_demo: demo }),
  ]);
  const c = (cats.data ?? []) as Cat[];
  const s = (states.data ?? []) as St[];

  return (
    <div className="space-y-8">
      <PageHeader
        title="Inteligência de mercado"
        description="Onde há mais oferta, mais procura e mais estoque parado, por categoria e por estado. Tudo calculado a partir do que está cadastrado no CRM."
        actions={<DemoToggle path="/admin/crm/mercado" params={{}} on={demo} />}
      />
      <Alert tone="info">Estes números refletem apenas a base da Libara, não o mercado inteiro. Quanto mais mercadorias, procuras e diagnósticos forem cadastrados, mais confiável fica a leitura.</Alert>
      <section className="space-y-3">
        <SectionTitle>Por categoria</SectionTitle>
        <Table head={["Categoria", "Ofertas", "Preço médio pedido", "Paradas", "Procuras", "Teto médio do comprador", "Interessados no diagnóstico", "Leitura"]} empty={!c.length}>
          {c.map((r) => {
            const read = reading(r);
            return (
              <tr key={r.category} className="hover:bg-neutral-50">
                <td className="px-4 py-3 font-medium text-navy-950">{r.category}</td>
                <td className="px-4 py-3 tabular-nums text-neutral-700">{r.offers}{r.offer_qty ? <span className="text-xs text-neutral-500"> · {formatNumber(r.offer_qty)} un.</span> : null}</td>
                <td className="px-4 py-3 tabular-nums text-neutral-700">{formatBRL(r.avg_ask_price)}</td>
                <td className="px-4 py-3 tabular-nums text-neutral-700">{r.stagnant_offers}{r.stagnant_value ? <span className="text-xs text-neutral-500"> · {formatBRL(r.stagnant_value)}</span> : null}</td>
                <td className="px-4 py-3 tabular-nums text-neutral-700">{r.demands}{r.demand_qty ? <span className="text-xs text-neutral-500"> · {formatNumber(r.demand_qty)} un.</span> : null}</td>
                <td className="px-4 py-3 tabular-nums text-neutral-700">{formatBRL(r.avg_max_price)}</td>
                <td className="px-4 py-3 tabular-nums text-neutral-700">{r.retailers_interested}</td>
                <td className={`px-4 py-3 text-xs font-medium ${read.tone}`}>{read.text}</td>
              </tr>
            );
          })}
        </Table>
      </section>
      <section className="space-y-3">
        <SectionTitle>Por estado</SectionTitle>
        <Table head={["UF", "Região", "Lojistas", "Fornecedores", "Ofertas", "Valor ofertado", "Procuras", "Valor parado"]} empty={!s.length}>
          {s.map((r) => (
            <tr key={r.state} className="hover:bg-neutral-50">
              <td className="px-4 py-3 font-medium text-navy-950">{r.state}</td>
              <td className="px-4 py-3 text-neutral-700">{r.region ?? "—"}</td>
              <td className="px-4 py-3 tabular-nums text-neutral-700">{r.retailers}</td>
              <td className="px-4 py-3 tabular-nums text-neutral-700">{r.suppliers}</td>
              <td className="px-4 py-3 tabular-nums text-neutral-700">{r.offers}</td>
              <td className="px-4 py-3 tabular-nums text-neutral-700">{formatBRL(r.offer_value)}</td>
              <td className="px-4 py-3 tabular-nums text-neutral-700">{r.demands}</td>
              <td className="px-4 py-3 tabular-nums text-neutral-700">{formatBRL(r.stagnant_value)}</td>
            </tr>
          ))}
        </Table>
      </section>
    </div>
  );
}
