import type { Metadata } from "next";
import Link from "next/link";
import { Badge, ButtonLink, Input, Select } from "@/components/ui";
import { DemoBadge, DemoToggle, FilterTabs, PageHeader, Table } from "@/components/crm/ui";
import { can, requireStaff } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { COMPANY_KIND, RELATIONSHIP, UF_LIST, label } from "@/lib/crm/labels";
import { wantsDemo } from "@/lib/crm/server";
import { formatDate } from "@/lib/utils/format";
import { formatDocument } from "@/lib/validation/documents";

export const metadata: Metadata = { title: "CRM — lojistas e fornecedores" };
const PAGE = 50;

type Row = {
  id: string; kind: string; legal_name: string; trade_name: string | null; document: string | null; city: string | null;
  state: string | null; relationship: string; segment: string | null; last_contact_at: string | null; is_demo: boolean;
  owner: { name: string } | null; representative: { name: string } | null;
};

export default async function CompaniesPage({
  searchParams,
}: { searchParams: Promise<{ tipo?: string; rel?: string; uf?: string; q?: string; demo?: string; page?: string }> }) {
  const session = await requireStaff("crm.read");
  const sp = await searchParams;
  const demo = wantsDemo(sp);
  const tipo = sp.tipo === "retailer" || sp.tipo === "supplier" ? sp.tipo : "all";
  const rel = sp.rel && sp.rel in RELATIONSHIP ? sp.rel : "";
  const uf = sp.uf && (UF_LIST as readonly string[]).includes(sp.uf) ? sp.uf : "";
  const q = (sp.q ?? "").trim().slice(0, 80);
  const page = Math.max(1, Number(sp.page) || 1);

  const supabase = await createClient();
  let query = supabase.from("crm_companies")
    .select("id, kind, legal_name, trade_name, document, city, state, relationship, segment, last_contact_at, is_demo, owner:crm_team_members(name), representative:crm_representatives(name)", { count: "exact" })
    .order("legal_name").range((page - 1) * PAGE, page * PAGE - 1);
  if (!demo) query = query.eq("is_demo", false);
  if (tipo !== "all") query = query.in("kind", [tipo, "both"]);
  if (rel) query = query.eq("relationship", rel);
  if (uf) query = query.eq("state", uf);
  if (q) {
    const digits = q.replace(/\D/g, "");
    const safe = q.replace(/[%,()*]/g, " ");
    query = digits.length >= 4 && digits.length === q.replace(/[.\-/\s]/g, "").length
      ? query.ilike("document", `${digits}%`)
      : query.or(`legal_name.ilike.%${safe}%,trade_name.ilike.%${safe}%,city.ilike.%${safe}%,segment.ilike.%${safe}%`);
  }
  const { data, count } = await query;
  const rows = (data ?? []) as unknown as Row[];
  const pages = Math.max(1, Math.ceil((count ?? 0) / PAGE));
  const base = (over: Record<string, string | undefined>) => {
    const p = new URLSearchParams();
    const all = { tipo: tipo === "all" ? undefined : tipo, rel: rel || undefined, uf: uf || undefined, q: q || undefined, demo: demo ? "1" : undefined, ...over };
    for (const [k, v] of Object.entries(all)) if (v) p.set(k, v);
    return `/admin/crm/empresas${p.size ? `?${p}` : ""}`;
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Lojistas e fornecedores"
        description="Cadastro completo de quem compra e de quem vende, com contatos, diagnóstico e histórico."
        actions={<>
          <DemoToggle path="/admin/crm/empresas" params={{ tipo: sp.tipo, rel, uf, q }} on={demo} />
          {can(session, "crm.write") && <>
            <ButtonLink href="/admin/crm/editar/empresa/novo?kind=retailer" size="sm">Novo lojista</ButtonLink>
            <ButtonLink href="/admin/crm/editar/empresa/novo?kind=supplier" size="sm" variant="outline">Novo fornecedor</ButtonLink>
          </>}
        </>}
      />
      <FilterTabs active={tipo} items={[
        { key: "all", label: "Todos", href: base({ tipo: undefined, page: undefined }) },
        { key: "retailer", label: "Lojistas", href: base({ tipo: "retailer", page: undefined }) },
        { key: "supplier", label: "Fornecedores", href: base({ tipo: "supplier", page: undefined }) },
      ]} />
      <form className="grid gap-2 sm:grid-cols-[1fr_180px_110px_auto]">
        {tipo !== "all" && <input type="hidden" name="tipo" value={tipo} />}
        {demo && <input type="hidden" name="demo" value="1" />}
        <Input name="q" defaultValue={q} placeholder="Nome, cidade, segmento ou CNPJ/CPF" aria-label="Buscar" />
        <Select name="rel" defaultValue={rel} aria-label="Relacionamento">
          <option value="">Qualquer relacionamento</option>
          {Object.entries(RELATIONSHIP).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </Select>
        <Select name="uf" defaultValue={uf} aria-label="UF">
          <option value="">UF</option>
          {UF_LIST.map((u) => <option key={u} value={u}>{u}</option>)}
        </Select>
        <button className="h-10 rounded-lg bg-navy-900 px-4 text-sm font-medium text-white hover:bg-navy-800">Filtrar</button>
      </form>

      <Table head={["Empresa", "Tipo", "Local", "Relacionamento", "Responsável", "Último contato"]} empty={!rows.length}>
        {rows.map((c) => (
          <tr key={c.id} className="hover:bg-neutral-50">
            <td className="px-4 py-3">
              <Link href={`/admin/crm/empresas/${c.id}`} className="font-medium text-navy-950 hover:underline">{c.trade_name || c.legal_name}</Link>{" "}
              <DemoBadge show={c.is_demo} />
              <p className="text-xs text-neutral-500">{c.document ? formatDocument(c.document) : "Sem documento"}{c.segment ? ` · ${c.segment}` : ""}</p>
            </td>
            <td className="px-4 py-3 text-neutral-700">{label(COMPANY_KIND, c.kind)}</td>
            <td className="px-4 py-3 text-neutral-700">{c.city ? `${c.city}/${c.state ?? ""}` : c.state ?? "—"}</td>
            <td className="px-4 py-3"><Badge tone={c.relationship === "active" ? "green" : c.relationship === "lost" || c.relationship === "inactive" ? "neutral" : "blue"}>{label(RELATIONSHIP, c.relationship)}</Badge></td>
            <td className="px-4 py-3 text-neutral-700">{c.owner?.name ?? c.representative?.name ?? "—"}</td>
            <td className="px-4 py-3 text-neutral-700">{formatDate(c.last_contact_at)}</td>
          </tr>
        ))}
      </Table>
      {pages > 1 && (
        <div className="flex items-center justify-between text-sm text-neutral-600">
          <span>{count} registros · página {page} de {pages}</span>
          <div className="flex gap-2">
            {page > 1 && <Link className="underline" href={base({ page: String(page - 1) })}>Anterior</Link>}
            {page < pages && <Link className="underline" href={base({ page: String(page + 1) })}>Próxima</Link>}
          </div>
        </div>
      )}
    </div>
  );
}
