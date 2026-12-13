import type { Metadata } from "next";
import Link from "next/link";
import { Badge, ButtonLink, Input, Select } from "@/components/ui";
import { DemoBadge, DemoToggle, PageHeader, Table } from "@/components/crm/ui";
import { can, requireStaff } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { DEMAND_STATUS, UF_LIST, companyName, formatNumber, label } from "@/lib/crm/labels";
import { wantsDemo } from "@/lib/crm/server";
import { formatBRL, formatDate } from "@/lib/utils/format";

export const metadata: Metadata = { title: "CRM — produtos procurados" };

type Row = {
  id: string; title: string; category: string; brand: string | null; quantity: number; unit: string; max_unit_price: number | null;
  target_unit_price: number | null; needed_by: string | null; status: string; state: string | null; is_demo: boolean;
  company: { id: string; legal_name: string; trade_name: string | null; state: string | null } | null;
  matches: { status: string }[];
};

export default async function DemandsPage({ searchParams }: { searchParams: Promise<{ status?: string; q?: string; uf?: string; demo?: string; sem?: string }> }) {
  const session = await requireStaff("crm.read");
  const sp = await searchParams;
  const demo = wantsDemo(sp);
  const status = sp.status === "all" ? "all" : sp.status && sp.status in DEMAND_STATUS ? sp.status : "active";
  const q = (sp.q ?? "").trim().slice(0, 80);
  const uf = sp.uf && (UF_LIST as readonly string[]).includes(sp.uf) ? sp.uf : "";
  const onlyUnmatched = sp.sem === "1";

  const supabase = await createClient();
  let query = supabase.from("crm_demands")
    .select("id, title, category, brand, quantity, unit, max_unit_price, target_unit_price, needed_by, status, state, is_demo, company:crm_companies(id, legal_name, trade_name, state), matches:crm_matches(status)")
    .order("needed_by", { ascending: true, nullsFirst: false }).order("created_at", { ascending: false }).limit(300);
  if (!demo) query = query.eq("is_demo", false);
  if (status === "active") query = query.in("status", ["open", "negotiating"]);
  else if (status !== "all") query = query.eq("status", status);
  if (uf) query = query.eq("state", uf);
  if (q) {
    const safe = q.replace(/[%,()*]/g, " ");
    query = query.or(`title.ilike.%${safe}%,category.ilike.%${safe}%,brand.ilike.%${safe}%`);
  }
  const { data } = await query;
  let rows = (data ?? []) as unknown as Row[];
  const live = (r: Row) => r.matches.filter((m) => m.status !== "discarded").length;
  if (onlyUnmatched) rows = rows.filter((r) => live(r) === 0);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Produtos procurados"
        description="O que os lojistas querem comprar. Cada procura é cruzada com as mercadorias disponíveis na tela de oportunidades."
        actions={<>
          <DemoToggle path="/admin/crm/procurados" params={{ status: sp.status, q, uf, sem: sp.sem }} on={demo} />
          {can(session, "crm.write") && <ButtonLink href="/admin/crm/editar/procurado/novo" size="sm">Novo procurado</ButtonLink>}
        </>}
      />
      <form className="grid gap-2 sm:grid-cols-[1fr_170px_110px_auto_auto]">
        {demo && <input type="hidden" name="demo" value="1" />}
        <Input name="q" defaultValue={q} placeholder="Produto, categoria ou marca" aria-label="Buscar" />
        <Select name="status" defaultValue={status} aria-label="Status">
          <option value="active">Em aberto ou negociando</option>
          {Object.entries(DEMAND_STATUS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          <option value="all">Todos</option>
        </Select>
        <Select name="uf" defaultValue={uf} aria-label="UF">
          <option value="">UF</option>
          {UF_LIST.map((u) => <option key={u} value={u}>{u}</option>)}
        </Select>
        <label className="flex items-center gap-2 text-sm text-neutral-700"><input type="checkbox" name="sem" value="1" defaultChecked={onlyUnmatched} /> Sem oferta compatível</label>
        <button className="h-10 rounded-lg bg-navy-900 px-4 text-sm font-medium text-white hover:bg-navy-800">Filtrar</button>
      </form>
      <Table head={["Procura", "Quem procura", "Quantidade", "Preço máx./un.", "Prazo", "Status", "Ofertas compatíveis"]} empty={!rows.length}>
        {rows.map((d) => (
          <tr key={d.id} className="hover:bg-neutral-50">
            <td className="px-4 py-3">
              <Link href={`/admin/crm/editar/procurado/${d.id}`} className="font-medium text-navy-950 hover:underline">{d.title}</Link> <DemoBadge show={d.is_demo} />
              <p className="text-xs text-neutral-500">{d.category}{d.brand ? ` · ${d.brand}` : ""}</p>
            </td>
            <td className="px-4 py-3">{d.company ? <Link className="text-neutral-700 hover:underline" href={`/admin/crm/empresas/${d.company.id}`}>{companyName(d.company)}</Link> : "—"}
              <p className="text-xs text-neutral-500">{d.state ?? d.company?.state ?? ""}</p></td>
            <td className="px-4 py-3 tabular-nums text-neutral-700">{formatNumber(d.quantity)} {d.unit}</td>
            <td className="px-4 py-3 tabular-nums text-neutral-700">{formatBRL(d.max_unit_price)}{d.target_unit_price !== null && <p className="text-xs text-neutral-500">ideal {formatBRL(d.target_unit_price)}</p>}</td>
            <td className="px-4 py-3 text-neutral-700">{formatDate(d.needed_by)}</td>
            <td className="px-4 py-3"><Badge tone={d.status === "open" ? "blue" : d.status === "negotiating" ? "amber" : d.status === "fulfilled" ? "green" : "neutral"}>{label(DEMAND_STATUS, d.status)}</Badge></td>
            <td className="px-4 py-3 tabular-nums">{live(d) ? <Link className="text-accent-700 hover:underline" href={`/admin/crm/oportunidades?procura=${d.id}${demo ? "&demo=1" : ""}`}>{live(d)}</Link> : <span className="text-amber-700">nenhuma</span>}</td>
          </tr>
        ))}
      </Table>
    </div>
  );
}
