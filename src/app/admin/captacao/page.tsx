import type { Metadata } from "next";
import Link from "next/link";
import { ChevronDown, SlidersHorizontal } from "lucide-react";
import { BarList } from "@/components/charts/bar-list";
import { Alert, Badge, ButtonLink, Card, HeroArt } from "@/components/ui";
import { CountTabs } from "@/components/ui/count-tabs";
import { Fold } from "@/components/ui/fold";
import { SideTabs } from "@/components/ui/side";
import { SearchBox } from "@/components/ui/search-box";
import { SupplyScene } from "@/components/ui/supply-scene";
import { SUPPLIER_STAGES, type SupplierStage } from "@/lib/acquisition";
import { can, requireStaff } from "@/lib/auth/session";
import { CONTACT_FILTERS, type ContactFilter } from "@/lib/crm/leads";
import { EVIDENCE, lotQty, type Evidence } from "@/lib/lots";
import { createClient } from "@/lib/supabase/server";
import { formatBRL } from "@/lib/utils/format";
import { NextContact } from "../aquisicao/badges";
import { ExportButton } from "../aquisicao/export-button";
import { leadOptions } from "../aquisicao/options";
import { SideSuspects } from "../aquisicao/side-switch";
import { sideSuspects, sideTabs } from "../aquisicao/sides";
import { readFilters, SUPPLIER_FILTERS as FILTERS, supplierLeadQuery, usedTags } from "../aquisicao/query";
import { Avatar } from "../clientes/parts";
import { FilterSelect } from "../funil/filter-select";
import { categoryOptions, categoryTree } from "../produtos/options";

export const metadata: Metadata = { title: "Captação de fornecedores" };
const PATH = "/admin/captacao", PAGE_SIZE = 24;
type Funnel = { stages: Partial<Record<SupplierStage, number>>; overdue: number; none: number; confirmed: number };

export default async function SupplierLeadsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const session = await requireStaff("crm.read"), sp = await searchParams;
  const one = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string).trim() : "");
  const f = readFilters(FILTERS, one), page = Math.max(1, Math.trunc(Number(one("pagina"))) || 1), writes = can(session, "crm.write");
  const supabase = await createClient();
  const [list, funnel, { team }, categories, tags, sides, suspects] = await Promise.all([
    supplierLeadQuery(supabase, f).range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1), supabase.rpc("supplier_funnel"), leadOptions({ owner: f.responsavel }), categoryTree(supabase, f.categoria), usedTags(supabase, "supplier_leads"),
    sideTabs(supabase, "supplier"), writes ? sideSuspects(supabase, "supplier") : [],
  ]);
  if (list.error && list.error.code !== "PGRST103") throw new Error(list.error.message);
  if (funnel.error) throw new Error(funnel.error.message);
  const rows = list.data ?? [], count = list.count ?? 0, pages = Math.max(1, Math.ceil(count / PAGE_SIZE)), n = funnel.data as unknown as Funnel;
  const filtered = FILTERS.some((k) => f[k]), more = (["etapa", "estoque", "categoria", "responsavel", "contato", "etiqueta", "aviso"] as const).filter((k) => f[k]).length;
  const stages = Object.keys(SUPPLIER_STAGES) as SupplierStage[], open = stages.filter((s) => s !== "won" && s !== "lost").reduce((t, s) => t + (n.stages[s] ?? 0), 0), any = stages.some((s) => n.stages[s]);
  const params = Object.fromEntries(FILTERS.filter((k) => k !== "q" && f[k]).map((k) => [k, f[k]]));
  const pageHref = (p: number) => `${PATH}?${new URLSearchParams({ ...params, ...(f.q && { q: f.q }), pagina: String(p) })}`;
  return (
    <div className="space-y-5">
      <section className="hero">
        <HeroArt />
        <div className="stagger-list relative">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <h1 className="text-3xl font-bold leading-tight sm:text-4xl">Captação de fornecedores</h1>
              <p className="mt-1.5 text-sm text-navy-100">{filtered ? `${count.toLocaleString("pt-BR")} ${count === 1 ? "empresa encontrada" : "empresas encontradas"}` : "Empresas que podem ter estoque parado para vender."}</p>
            </div>
            <div className="flex flex-wrap gap-2 empty:hidden">
              {writes && <ButtonLink href={`${PATH}/novo`}>Nova empresa</ButtonLink>}
              {writes && <ButtonLink href="/admin/aquisicao/importar?tipo=fornecedores" variant="outlineInverted">Importar</ButtonLink>}
              {can(session, "crm.export") && count > 0 && <ExportButton audience="supplier" count={count} />}
            </div>
          </div>
          <div className="mt-5"><SideTabs label="Lojistas ou fornecedores" tabs={sides} /></div>
          <div className="mt-3 max-w-xl">
            <SearchBox path={PATH} params={params} q={f.q} label="Buscar empresas" placeholder="Empresa, telefone ou produto" />
          </div>
          <details open={more > 0} className="group mt-2 max-w-4xl">
            <summary className="flex w-fit cursor-pointer list-none items-center gap-2 rounded-xl py-3 text-sm font-medium text-navy-100 hover:text-white [&::-webkit-details-marker]:hidden">
              <SlidersHorizontal aria-hidden className="h-4 w-4 text-accent-500" />Filtros{more > 0 && ` (${more})`}<ChevronDown aria-hidden className="h-4 w-4 transition duration-300 group-open:rotate-180" />
            </summary>
            <div className="mt-2 grid grid-cols-2 gap-3 group-open:animate-enter lg:grid-cols-4">
              <FilterSelect path={PATH} name="etapa" label="Etapa" all="Em aberto" value={f.etapa} options={[{ id: "todas", name: "Todas" }, ...stages.map((s) => ({ id: s, name: SUPPLIER_STAGES[s].label }))]} />
              <FilterSelect path={PATH} name="estoque" label="Estoque" all="Qualquer" value={f.estoque} options={Object.entries(EVIDENCE).map(([id, e]) => ({ id, name: e.label }))} />
              <FilterSelect path={PATH} name="categoria" label="Categoria" all="Todas" value={f.categoria} options={categoryOptions(categories)} />
              <FilterSelect path={PATH} name="responsavel" label="Responsável" all="Todos" value={f.responsavel} options={[...team, { id: "sem", name: "Sem responsável" }]} />
              <FilterSelect path={PATH} name="contato" label="Próximo contato" all="Qualquer" value={f.contato} options={(Object.keys(CONTACT_FILTERS) as ContactFilter[]).map((k) => ({ id: k, name: CONTACT_FILTERS[k] }))} />
              {(tags.length > 0 || f.etiqueta) && <FilterSelect path={PATH} name="etiqueta" label="Etiqueta" all="Todas" value={f.etiqueta} options={[...new Set([...tags, ...(f.etiqueta ? [f.etiqueta] : [])])].map((t) => ({ id: t, name: t }))} />}
              <FilterSelect path={PATH} name="aviso" label="Autorização" all="Qualquer" value={f.aviso} options={[{ id: "nao", name: "Não contatar" }]} />
            </div>
          </details>
        </div>
      </section>

      {one("exportar") && <Alert tone="warning">{one("exportar") === "vazio" ? "Nenhuma empresa com esses filtros. A planilha não foi gerada." : "Escreva o motivo para baixar a planilha."}</Alert>}
      {any && (
        <CountTabs label="Situação das empresas" tabs={[
          { label: "Em aberto", value: open, href: PATH, on: !filtered },
          { label: "Atrasados", value: n.overdue, href: `${PATH}?contato=overdue`, on: f.contato === "overdue", alert: true },
          { label: "Sem data", value: n.none, href: `${PATH}?contato=none`, on: f.contato === "none" },
          { label: "Confirmados", value: n.confirmed, href: `${PATH}?estoque=confirmed`, on: f.estoque === "confirmed" },
        ]} />
      )}
      {any && !filtered && page === 1 && (
        <Fold title="Funil dos fornecedores" note={`${(n.stages.won ?? 0).toLocaleString("pt-BR")} já ${n.stages.won === 1 ? "virou fornecedor" : "viraram fornecedores"}. Toque para ver as etapas.`}>
          <BarList empty="Nenhuma empresa no funil." bars={stages.map((s) => ({ key: s, name: SUPPLIER_STAGES[s].label, value: n.stages[s] ?? 0, href: `${PATH}?etapa=${s}` }))} />
        </Fold>
      )}
      {writes && !filtered && page === 1 && <SideSuspects entity="supplier_lead" items={suspects} />}
      {!rows.length ? (
        <Card className="overflow-hidden px-6 pb-9 pt-7 text-center">
          <SupplyScene className="mx-auto w-52" />
          <h2 className="mt-4 text-lg font-semibold text-navy-950">{filtered || page > 1 ? "Nenhuma empresa com esses filtros" : "Nenhuma empresa em aberto"}</h2>
          <p className="mx-auto mt-1.5 max-w-sm text-sm leading-relaxed text-neutral-600">{filtered || page > 1 ? "Mude a busca ou os filtros." : "Cadastre uma empresa, importe uma lista ou divulgue o formulário de venda de estoque."}</p>
          {filtered || page > 1 ? <ButtonLink href={PATH} variant="outline" className="mt-5">Limpar filtros</ButtonLink> : (
            <div className="mt-5 flex flex-wrap justify-center gap-3">{writes && <ButtonLink href={`${PATH}/novo`}>Cadastrar empresa</ButtonLink>}<ButtonLink href="/vender-estoque" variant="outline">Ver o formulário</ButtonLink></div>
          )}
        </Card>
      ) : (
        <>
          <ul key={`${new URLSearchParams(f)}-${page}`} className="stagger-list grid grid-cols-1 gap-3 lg:grid-cols-2">
            {rows.map((l) => {
              const stage = SUPPLIER_STAGES[l.stage as SupplierStage], ev = EVIDENCE[l.evidence as Evidence];
              return (
                <li key={l.id}>
                  <Link href={`${PATH}/${l.id}`} className="group flex h-full items-start gap-3.5 rounded-2xl border border-neutral-200/80 bg-white p-4 text-sm shadow-card transition duration-300 hover:-translate-y-0.5 hover:shadow-lg active:scale-[0.98]">
                    <Avatar name={l.company_name!} side="supplier" />
                    <div className="min-w-0 flex-1">
                      <p className="break-words text-base font-semibold leading-snug text-navy-950">{l.company_name}</p>
                      <p className="mt-0.5 break-words text-neutral-600">{[[l.city, l.state].filter(Boolean).join(" / "), l.category_name].filter(Boolean).join(" · ") || "Cidade não informada"}</p>
                      <p className="mt-1 line-clamp-2 break-words text-neutral-800">{l.products || "Estoque não informado"}</p>
                      <p className="mt-2.5 flex flex-wrap items-center gap-1.5"><Badge tone={stage.tone}>{stage.label}</Badge><Badge tone={ev.tone}>{ev.label}</Badge>{l.blocked_at && <Badge tone="amber">Não contatar</Badge>}</p>
                      <div className="mt-3 flex flex-wrap items-end justify-between gap-x-4 gap-y-1 border-t border-neutral-100 pt-3">
                        <p><span className="block text-xs text-neutral-600">Próximo contato</span><NextContact at={l.next_contact_at} /></p>
                        <p className="text-right">{l.asked_value !== null && <span className="block font-semibold tabular-nums text-navy-950">{formatBRL(l.asked_value)}</span>}{l.quantity !== null && <span className="text-xs text-neutral-600">{lotQty(l.quantity, l.unit!)}</span>}</p>
                      </div>
                      <p className="mt-1.5 text-xs text-neutral-600">{l.owner_name ? `Responsável: ${l.owner_name}` : "Sem responsável"}</p>
                    </div>
                  </Link>
                </li>
              );
            })}
          </ul>
          {pages > 1 && (
            <nav aria-label="Páginas" className="flex items-center justify-center gap-3 text-sm text-neutral-600">
              {page > 1 && <ButtonLink href={pageHref(page - 1)} variant="outline" size="sm">Anterior</ButtonLink>}Página {page} de {pages}{page < pages && <ButtonLink href={pageHref(page + 1)} variant="outline" size="sm">Próxima</ButtonLink>}
            </nav>
          )}
        </>
      )}
    </div>
  );
}
