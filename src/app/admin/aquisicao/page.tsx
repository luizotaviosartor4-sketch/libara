import type { Metadata } from "next";
import Link from "next/link";
import { ChevronDown, SlidersHorizontal } from "lucide-react";
import { Alert, Badge, ButtonLink, Card, HeroArt, StoreScene } from "@/components/ui";
import { CountTabs } from "@/components/ui/count-tabs";
import { SideTabs } from "@/components/ui/side";
import { SearchBox } from "@/components/ui/search-box";
import { can, requireStaff } from "@/lib/auth/session";
import { CONTACT_FILTERS, endOfToday, LEAD_RATINGS, type ContactFilter } from "@/lib/crm/leads";
import { createClient } from "@/lib/supabase/server";
import { formatBRL, formatPhone } from "@/lib/utils/format";
import { UF } from "@/lib/validation/uf";
import { Avatar } from "../clientes/parts";
import { FilterSelect } from "../funil/filter-select";
import { NextContact, RatingBadge, StageBadge } from "./badges";
import { ExportButton } from "./export-button";
import { leadOptions } from "./options";
import { SideSuspects } from "./side-switch";
import { sideSuspects, sideTabs } from "./sides";
import { LEAD_FILTERS as FILTERS, leadQuery, readFilters, usedTags } from "./query";

export const metadata: Metadata = { title: "Leads" };

const PATH = "/admin/aquisicao";
const PAGE_SIZE = 24;

export default async function LeadsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const session = await requireStaff("crm.read");
  const sp = await searchParams;
  const one = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string).trim() : "");
  const f = readFilters(FILTERS, one);
  const page = Math.max(1, Math.trunc(Number(one("pagina"))) || 1);
  const writes = can(session, "crm.write");
  const supabase = await createClient();
  const now = new Date().toISOString();
  const today = endOfToday().toISOString();

  const open = () => supabase.from("v_leads").select("id", { count: "exact", head: true }).eq("status", "open");
  const [list, options, stages, tags, total, overdue, due, unset, sides, suspects] = await Promise.all([
    leadQuery(supabase, f).range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1),
    leadOptions({ segment: f.segmento, owner: f.responsavel }),
    supabase.from("pipeline_stages").select("code, name").order("sort_order"),
    usedTags(supabase, "leads"),
    open(), open().lt("next_contact_at", now), open().gte("next_contact_at", now).lte("next_contact_at", today), open().is("next_contact_at", null).is("blocked_at", null),
    sideTabs(supabase, "buyer"), writes ? sideSuspects(supabase, "buyer") : [],
  ]);
  // PGRST103: página além do fim (ex.: link antigo). Mostra vazio em vez de erro.
  if (list.error && list.error.code !== "PGRST103") throw new Error(list.error.message);
  const failed = stages.error ?? total.error ?? overdue.error ?? due.error ?? unset.error;
  if (failed) throw new Error(failed.message);

  const leads = list.data ?? [];
  const count = list.count ?? 0;
  const pages = Math.max(1, Math.ceil(count / PAGE_SIZE));
  const filtered = FILTERS.some((k) => f[k]);
  const pageHref = (n: number) => `${PATH}?${new URLSearchParams([...FILTERS.filter((k) => f[k]).map((k): [string, string] => [k, f[k]]), ["pagina", String(n)]])}`;

  const params = Object.fromEntries(FILTERS.filter((k) => k !== "q" && f[k]).map((k) => [k, f[k]]));
  const more = (["etapa", "classe", "segmento", "responsavel", "estado", "contato", "etiqueta", "aviso"] as const).filter((k) => f[k]).length;
  const shortcut = (k: ContactFilter) => `${PATH}?contato=${k}`;

  return (
    <div className="space-y-5">
      <section className="hero">
        <HeroArt />
        <div className="stagger-list relative">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <h1 className="text-3xl font-bold leading-tight sm:text-4xl">Leads</h1>
              <p className="mt-1.5 text-sm text-navy-100">
                {filtered ? `${count.toLocaleString("pt-BR")} ${count === 1 ? "lead encontrado" : "leads encontrados"}` : "Lojistas em prospecção e os próximos contatos."}
              </p>
            </div>
            <div className="flex flex-wrap gap-2 empty:hidden">
              {writes && <ButtonLink href={`${PATH}/novo`}>Novo lead</ButtonLink>}
              {writes && <ButtonLink href={`${PATH}/importar`} variant="outlineInverted">Importar</ButtonLink>}
              {can(session, "crm.export") && count > 0 && <ExportButton audience="buyer" count={count} />}
            </div>
          </div>
          <div className="mt-5"><SideTabs label="Lojistas ou fornecedores" tabs={sides} /></div>
          <div className="mt-3 max-w-xl">
            <SearchBox path={PATH} params={params} q={f.q} label="Buscar leads" placeholder="Loja, telefone, cidade ou produto" />
          </div>
          <details open={more > 0} className="group mt-2 max-w-4xl">
            <summary className="flex w-fit cursor-pointer list-none items-center gap-2 rounded-xl py-3 text-sm font-medium text-navy-100 hover:text-white [&::-webkit-details-marker]:hidden">
              <SlidersHorizontal aria-hidden className="h-4 w-4 text-accent-500" />Filtros{more > 0 && ` (${more})`}
              <ChevronDown aria-hidden className="h-4 w-4 transition duration-300 group-open:rotate-180" />
            </summary>
            <div className="mt-2 grid grid-cols-2 gap-3 group-open:animate-enter lg:grid-cols-4">
              <FilterSelect path={PATH} name="etapa" label="Etapa" all="Em aberto" value={f.etapa} options={[{ id: "todas", name: "Todas" }, ...stages.data!.map((s) => ({ id: s.code, name: s.name }))]} />
              <FilterSelect path={PATH} name="classe" label="Classificação" all="Todas" value={f.classe} options={[...LEAD_RATINGS.map((r) => ({ id: r, name: `Classe ${r}` })), { id: "sem", name: "Sem classificação" }]} />
              <FilterSelect path={PATH} name="segmento" label="Segmento" all="Todos" value={f.segmento} options={options.segments} />
              <FilterSelect path={PATH} name="responsavel" label="Responsável" all="Todos" value={f.responsavel} options={[...options.team, { id: "sem", name: "Sem responsável" }]} />
              <FilterSelect path={PATH} name="estado" label="Estado" all="Todos" value={f.estado} options={UF.map((u) => ({ id: u, name: u }))} />
              <FilterSelect path={PATH} name="contato" label="Próximo contato" all="Qualquer" value={f.contato} options={(Object.keys(CONTACT_FILTERS) as ContactFilter[]).map((k) => ({ id: k, name: CONTACT_FILTERS[k] }))} />
              {(tags.length > 0 || f.etiqueta) && <FilterSelect path={PATH} name="etiqueta" label="Etiqueta" all="Todas" value={f.etiqueta} options={[...new Set([...tags, ...(f.etiqueta ? [f.etiqueta] : [])])].map((t) => ({ id: t, name: t }))} />}
              <FilterSelect path={PATH} name="aviso" label="Autorização" all="Qualquer" value={f.aviso} options={[{ id: "alertas", name: "Quer oportunidades" }, { id: "nao", name: "Não contatar" }]} />
            </div>
          </details>
        </div>
      </section>

      {one("exportar") && <Alert tone="warning">{one("exportar") === "vazio" ? "Nenhum contato com esses filtros. A planilha não foi gerada." : "Escreva o motivo para baixar a planilha."}</Alert>}
      {total.count! > 0 && (
        <CountTabs label="Próximos contatos" tabs={[
          { label: "Em aberto", value: total.count!, href: PATH, on: !filtered },
          { label: "Atrasados", value: overdue.count!, href: shortcut("overdue"), on: f.contato === "overdue", alert: true },
          { label: "Hoje", value: due.count!, href: shortcut("today"), on: f.contato === "today" },
          { label: "Sem data", value: unset.count!, href: shortcut("none"), on: f.contato === "none" },
        ]} />
      )}

      {writes && !filtered && page === 1 && <SideSuspects entity="lead" items={suspects} />}
      {!leads.length ? (
        <Card key={`vazio-${filtered}`} className="overflow-hidden px-6 pb-9 pt-7 text-center">
          <StoreScene className="mx-auto w-52" />
          <div className="stagger-list">
            <h2 className="mt-4 text-lg font-semibold text-navy-950">{filtered || page > 1 ? "Nenhum lead com esses filtros" : "Nenhum lead em aberto"}</h2>
            <p className="mx-auto mt-1.5 max-w-sm text-sm leading-relaxed text-neutral-600">{filtered || page > 1 ? "Mude a busca ou os filtros." : "Cadastre uma loja ou traga sua lista de uma planilha."}</p>
            {filtered || page > 1 ? <ButtonLink href={PATH} variant="outline" className="mt-5">Limpar filtros</ButtonLink> : writes && (
              <div className="mt-5 flex flex-wrap justify-center gap-3">
                <ButtonLink href={`${PATH}/novo`}>Cadastrar lead</ButtonLink>
                <ButtonLink href={`${PATH}/importar`} variant="outline">Importar PDF ou planilha</ButtonLink>
              </div>
            )}
          </div>
        </Card>
      ) : (
        <>
          <ul key={`${new URLSearchParams(f)}-${page}`} className="stagger-list grid grid-cols-1 gap-3 lg:grid-cols-2">
            {leads.map((l) => (
              <li key={l.id}>
                <Link href={`${PATH}/${l.id}`} className="group flex h-full items-start gap-3.5 rounded-2xl border border-neutral-200/80 bg-white p-4 text-sm shadow-card transition duration-300 hover:-translate-y-0.5 hover:shadow-lg active:scale-[0.98]">
                  <Avatar name={l.company_name ?? ""} side="buyer" />
                  <div className="min-w-0 flex-1">
                    <p className="break-words text-base font-semibold leading-snug text-navy-950">{l.company_name}</p>
                    <p className="mt-0.5 break-words text-neutral-600">{[[l.city, l.state].filter(Boolean).join(" / "), l.segment_name].filter(Boolean).join(" · ") || "Cidade não informada"}</p>
                    <p className="break-words text-neutral-600">{[l.contact_name, l.whatsapp || l.phone ? formatPhone((l.whatsapp ?? l.phone)!) : null].filter(Boolean).join(" · ") || "Sem contato informado"}</p>
                    <p className="mt-2.5 flex flex-wrap items-center gap-1.5"><StageBadge code={l.stage_code} name={l.stage_name} />{l.rating && <RatingBadge rating={l.rating} />}{l.blocked_at ? <Badge tone="amber">Não contatar</Badge> : l.alerts_at && <Badge tone="green">Quer oportunidades</Badge>}</p>
                    <p className="mt-2.5 text-xs text-neutral-600">Próximo contato: <NextContact at={l.next_contact_at} /></p>
                    <p className="mt-0.5 text-xs text-neutral-600">{[l.owner_name ? `Responsável: ${l.owner_name}` : "Sem responsável", l.purchase_potential !== null && `${formatBRL(l.purchase_potential)} por mês`].filter(Boolean).join(" · ")}</p>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
          {pages > 1 && (
            <nav aria-label="Páginas" className="flex items-center justify-center gap-3 text-sm text-neutral-600">
              {page > 1 && <ButtonLink href={pageHref(page - 1)} variant="outline" size="sm">Anterior</ButtonLink>}
              Página {page} de {pages}
              {page < pages && <ButtonLink href={pageHref(page + 1)} variant="outline" size="sm">Próxima</ButtonLink>}
            </nav>
          )}
        </>
      )}
    </div>
  );
}
