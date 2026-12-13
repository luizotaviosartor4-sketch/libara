import type { Metadata } from "next";
import Link from "next/link";
import { Badge, ButtonLink, Input, Select } from "@/components/ui";
import { DemoBadge, DemoToggle, FilterTabs, PageHeader, Table } from "@/components/crm/ui";
import { can, requireStaff } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { CONDITION, OFFER_STATUS, UF_LIST, companyName, formatNumber, label } from "@/lib/crm/labels";
import { wantsDemo } from "@/lib/crm/server";
import { formatBRL, formatDate } from "@/lib/utils/format";

export const metadata: Metadata = { title: "CRM — mercadorias" };

type Row = {
  id: string; title: string; category: string; brand: string | null; condition: string; quantity: number; unit: string;
  unit_price: number | null; total_value: number | null; is_stagnant: boolean; stagnant_since: string | null; status: string;
  state: string | null; is_demo: boolean; company: { id: string; legal_name: string; trade_name: string | null; state: string | null } | null;
  matches: { count: number }[];
};

export default async function OffersPage({ searchParams }: { searchParams: Promise<{ parada?: string; status?: string; q?: string; uf?: string; demo?: string }> }) {
  const session = await requireStaff("crm.read");
  const sp = await searchParams;
  const demo = wantsDemo(sp);
  const stagnant = sp.parada === "1";
  const status = sp.status && sp.status in OFFER_STATUS ? sp.status : "available";
  const q = (sp.q ?? "").trim().slice(0, 80);
  const uf = sp.uf && (UF_LIST as readonly string[]).includes(sp.uf) ? sp.uf : "";

  const supabase = await createClient();
  let query = supabase.from("crm_offers")
    .select("id, title, category, brand, condition, quantity, unit, unit_price, total_value, is_stagnant, stagnant_since, status, state, is_demo, company:crm_companies(id, legal_name, trade_name, state), matches:crm_matches(count)")
    .eq("status", status).order("is_stagnant", { ascending: false }).order("created_at", { ascending: false }).limit(300);
  if (!demo) query = query.eq("is_demo", false);
  if (stagnant) query = query.eq("is_stagnant", true);
  if (uf) query = query.eq("state", uf);
  if (q) {
    const safe = q.replace(/[%,()*]/g, " ");
    query = query.or(`title.ilike.%${safe}%,category.ilike.%${safe}%,brand.ilike.%${safe}%`);
  }
  const { data } = await query;
  const rows = (data ?? []) as unknown as Row[];
  const total = rows.reduce((s, r) => s + Number(r.total_value ?? 0), 0);
  const href = (over: Record<string, string | undefined>) => {
    const p = new URLSearchParams();
    for (const [k, v] of Object.entries({ parada: stagnant ? "1" : undefined, status: status === "available" ? undefined : status, q: q || undefined, uf: uf || undefined, demo: demo ? "1" : undefined, ...over })) if (v) p.set(k, v);
    return `/admin/crm/mercadorias${p.size ? `?${p}` : ""}`;
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Mercadorias disponíveis e paradas"
        description="O que fornecedores e lojistas têm para vender. Mercadorias paradas ganham prioridade no cruzamento com quem procura."
        actions={<>
          <DemoToggle path="/admin/crm/mercadorias" params={{ parada: sp.parada, status: sp.status, q, uf }} on={demo} />
          {can(session, "crm.write") && <ButtonLink href="/admin/crm/editar/mercadoria/novo" size="sm">Nova mercadoria</ButtonLink>}
        </>}
      />
      <FilterTabs active={stagnant ? "stagnant" : "all"} items={[
        { key: "all", label: "Todas", href: href({ parada: undefined }) },
        { key: "stagnant", label: "Somente paradas", href: href({ parada: "1" }) },
      ]} />
      <form className="grid gap-2 sm:grid-cols-[1fr_170px_110px_auto]">
        {stagnant && <input type="hidden" name="parada" value="1" />}
        {demo && <input type="hidden" name="demo" value="1" />}
        <Input name="q" defaultValue={q} placeholder="Produto, categoria ou marca" aria-label="Buscar" />
        <Select name="status" defaultValue={status} aria-label="Status">
          {Object.entries(OFFER_STATUS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </Select>
        <Select name="uf" defaultValue={uf} aria-label="UF">
          <option value="">UF</option>
          {UF_LIST.map((u) => <option key={u} value={u}>{u}</option>)}
        </Select>
        <button className="h-10 rounded-lg bg-navy-900 px-4 text-sm font-medium text-white hover:bg-navy-800">Filtrar</button>
      </form>
      {rows.length > 0 && <p className="text-sm text-neutral-600">{rows.length} mercadoria(s) · valor pedido somado {formatBRL(total)}</p>}
      <Table head={["Produto", "Quem tem", "Quantidade", "Preço/un.", "Total", "Situação", "Oportunidades"]} empty={!rows.length}>
        {rows.map((o) => (
          <tr key={o.id} className="hover:bg-neutral-50">
            <td className="px-4 py-3">
              <Link href={`/admin/crm/editar/mercadoria/${o.id}`} className="font-medium text-navy-950 hover:underline">{o.title}</Link> <DemoBadge show={o.is_demo} />
              <p className="text-xs text-neutral-500">{o.category}{o.brand ? ` · ${o.brand}` : ""} · {label(CONDITION, o.condition)}</p>
            </td>
            <td className="px-4 py-3">{o.company ? <Link className="text-neutral-700 hover:underline" href={`/admin/crm/empresas/${o.company.id}`}>{companyName(o.company)}</Link> : "—"}
              <p className="text-xs text-neutral-500">{o.state ?? o.company?.state ?? ""}</p></td>
            <td className="px-4 py-3 tabular-nums text-neutral-700">{formatNumber(o.quantity)} {o.unit}</td>
            <td className="px-4 py-3 tabular-nums text-neutral-700">{formatBRL(o.unit_price)}</td>
            <td className="px-4 py-3 tabular-nums text-neutral-700">{formatBRL(o.total_value)}</td>
            <td className="px-4 py-3">{o.is_stagnant ? <Badge tone="amber">Parada{o.stagnant_since ? ` desde ${formatDate(o.stagnant_since)}` : ""}</Badge> : <Badge tone="green">{label(OFFER_STATUS, o.status)}</Badge>}</td>
            <td className="px-4 py-3 tabular-nums text-neutral-700">{o.matches?.[0]?.count ? <Link className="text-accent-700 hover:underline" href={`/admin/crm/oportunidades?oferta=${o.id}${demo ? "&demo=1" : ""}`}>{o.matches[0].count}</Link> : "0"}</td>
          </tr>
        ))}
      </Table>
    </div>
  );
}
