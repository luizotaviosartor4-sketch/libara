import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, MapPin, Truck } from "lucide-react";
import { Badge, ButtonLink, Card, FloatingSquares } from "@/components/ui";
import { SearchBox } from "@/components/ui/search-box";
import { SupplyScene } from "@/components/ui/supply-scene";
import { can, requireStaff } from "@/lib/auth/session";
import { searchTerm } from "@/lib/crm/leads";
import { createClient } from "@/lib/supabase/server";
import { NextContact } from "../aquisicao/badges";
import { leadOptions } from "../aquisicao/options";
import { Avatar, ContactShortcuts } from "../clientes/parts";
import { FilterSelect } from "../funil/filter-select";
import { Score } from "./score";

export const metadata: Metadata = { title: "Fornecedores" };

const PAGE_SIZE = 24;
const PATH = "/admin/fornecedores";
const SHOW = [{ id: "retorno", name: "Com retorno atrasado" }, { id: "negociando", name: "Em negociação" }, { id: "inativos", name: "Inativos" }];

export default async function SuppliersPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const session = await requireStaff("suppliers.read");
  const sp = await searchParams;
  const one = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string).trim() : "");
  const q = one("q").slice(0, 80);
  const segment = /^[0-9a-f-]{36}$/i.test(one("segmento")) ? one("segmento") : "";
  const show = SHOW.find((s) => s.id === one("mostrar"))?.id ?? "";
  const page = Math.max(1, Math.trunc(Number(one("pagina"))) || 1);
  const writes = can(session, "suppliers.write");
  const supabase = await createClient();
  const now = new Date().toISOString();

  let list = supabase.from("v_suppliers").select("*", { count: "exact" }).eq("active", show !== "inativos");
  if (segment) list = list.contains("segment_ids", [segment]);
  if (show === "retorno") list = list.lt("next_action_at", now);
  if (show === "negociando") list = list.gt("open_negotiations", 0);
  const term = searchTerm(q);
  if (term) list = list.like("search", `%${term}%`);
  const active = () => supabase.from("v_suppliers").select("id", { count: "exact", head: true }).eq("active", true);
  const [{ data, count, error }, total, overdue, { segments }] = await Promise.all([
    list.order("name").order("id").range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1),
    active(), active().lt("next_action_at", now), leadOptions({ segment }),
  ]);
  // PGRST103: página além do fim (ex.: link antigo). Mostra vazio em vez de erro.
  if (error && error.code !== "PGRST103") throw new Error(error.message);
  if (total.error || overdue.error) throw new Error((total.error ?? overdue.error)!.message);

  const suppliers = data ?? [];
  const filtered = Boolean(q || segment || show);
  const pages = Math.max(1, Math.ceil((count ?? 0) / PAGE_SIZE));
  const filters = { ...(segment && { segmento: segment }), ...(show && { mostrar: show }) };
  const pageHref = (n: number) => `${PATH}?${new URLSearchParams({ ...filters, ...(q && { q }), pagina: String(n) })}`;
  const plural = (n: number, a: string, b: string) => `${n.toLocaleString("pt-BR")} ${n === 1 ? a : b}`;
  const summary = filtered ? plural(count ?? 0, "fornecedor encontrado", "fornecedores encontrados")
    : total.count ? [plural(total.count, "fornecedor ativo", "fornecedores ativos"), overdue.count ? plural(overdue.count, "retorno atrasado", "retornos atrasados") : ""].filter(Boolean).join(" · ")
    : "De quem a LIBARA compra, com condições e negociações.";

  return (
    <div className="space-y-5">
      <section className="brand-surface relative overflow-hidden rounded-3xl p-6 text-white shadow-card sm:p-8">
        <FloatingSquares />
        <div className="stagger-list relative">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <h1 className="text-3xl font-bold leading-tight sm:text-4xl">Fornecedores</h1>
              <p className="mt-1.5 text-sm text-navy-100">{summary}</p>
            </div>
            {writes && <ButtonLink href={`${PATH}/novo`}>Novo fornecedor</ButtonLink>}
          </div>
          <div className="mt-5 grid max-w-3xl grid-cols-2 gap-3 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)]">
            <div className="col-span-2 lg:col-span-1"><SearchBox path={PATH} params={filters} q={q} label="Buscar fornecedores" placeholder="Empresa, produto ou cidade" /></div>
            <FilterSelect path={PATH} name="segmento" label="Segmento" all="Todos" value={segment} options={segments} />
            <FilterSelect path={PATH} name="mostrar" label="Mostrar" all="Ativos" value={show} options={SHOW} />
          </div>
        </div>
      </section>

      {!suppliers.length ? (
        <Card key={`vazio-${filtered}`} className="overflow-hidden px-6 pb-9 pt-7 text-center">
          <SupplyScene className="mx-auto w-56" />
          <div className="stagger-list">
            <h2 className="mt-4 text-lg font-semibold text-navy-950">{filtered || page > 1 ? "Nenhum fornecedor encontrado" : "Cadastre seu primeiro fornecedor"}</h2>
            <p className="mx-auto mt-1.5 max-w-sm text-sm leading-relaxed text-neutral-600">
              {filtered || page > 1 ? "Mude a busca ou os filtros." : "Guarde contato, prazos, condições e tudo o que foi negociado. Depois, os produtos ficam ligados a ele."}
            </p>
            {filtered || page > 1 ? <ButtonLink href={PATH} variant="outline" className="mt-5">Limpar filtros</ButtonLink>
              : writes && <ButtonLink href={`${PATH}/novo`} className="mt-5">Cadastrar fornecedor</ButtonLink>}
          </div>
        </Card>
      ) : (
        <ul key={`${q}-${segment}-${show}-${page}`} className="stagger-list grid grid-cols-1 gap-3 lg:grid-cols-2">
          {suppliers.map((s) => {
            const name = s.name!;
            const place = [s.city, s.state].filter(Boolean).join(" / ");
            return (
              <li key={s.id}>
                <Card className="flex h-full flex-col gap-4 p-4 transition duration-300 hover:shadow-lg sm:p-5">
                  <div className="flex items-start gap-3.5">
                    <Avatar name={name} />
                    <div className="min-w-0 flex-1">
                      <h2 className="break-words font-semibold leading-snug text-navy-950"><Link href={`${PATH}/${s.id}`} className="hover:underline">{name}</Link></h2>
                      <p className="mt-0.5"><Score score={s.score} count={s.evaluations ?? 0} /></p>
                      {(place || s.lead_time_days !== null) && (
                        <p className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-sm text-neutral-600">
                          {place && <span className="inline-flex items-center gap-1"><MapPin aria-hidden className="h-3.5 w-3.5" />{place}</span>}
                          {s.lead_time_days !== null && <span className="inline-flex items-center gap-1"><Truck aria-hidden className="h-3.5 w-3.5" />Entrega em {plural(s.lead_time_days, "dia", "dias")}</span>}
                        </p>
                      )}
                    </div>
                  </div>
                  {s.products_available && <p className="line-clamp-2 break-words text-sm leading-relaxed text-neutral-700">{s.products_available}</p>}
                  {s.segment_names!.length > 0 && <p className="flex flex-wrap gap-1.5">{s.segment_names!.map((n) => <Badge key={n}>{n}</Badge>)}</p>}
                  {(s.contact_name || s.whatsapp || s.phone || s.email) && (
                    <div className="flex items-center gap-3 rounded-2xl bg-neutral-50 p-3">
                      <p className="min-w-0 flex-1 truncate text-sm font-medium text-neutral-900">{s.contact_name || "Contato"}</p>
                      <ContactShortcuts name={name} phone={s.phone} whatsapp={s.whatsapp ?? s.phone} email={s.email} />
                    </div>
                  )}
                  <p className="mt-auto flex items-center justify-between gap-3 text-sm text-neutral-600">
                    {s.open_negotiations ? <span>{plural(s.open_negotiations, "negociação aberta", "negociações abertas")}{s.next_action_at && <><br />Retorno: <NextContact at={s.next_action_at} /></>}</span> : <span>Nenhuma negociação aberta</span>}
                    <Link href={`${PATH}/${s.id}`} aria-label={`Abrir ficha de ${name}`} className="-my-2 inline-flex shrink-0 items-center gap-1 py-2 font-medium text-accent-700 hover:underline">Abrir ficha <ArrowRight aria-hidden className="h-4 w-4" /></Link>
                  </p>
                </Card>
              </li>
            );
          })}
        </ul>
      )}
      {pages > 1 && (
        <nav aria-label="Páginas" className="flex items-center justify-center gap-3 text-sm text-neutral-600">
          {page > 1 && <ButtonLink href={pageHref(page - 1)} variant="outline" size="sm">Anterior</ButtonLink>}
          Página {page} de {pages}
          {page < pages && <ButtonLink href={pageHref(page + 1)} variant="outline" size="sm">Próxima</ButtonLink>}
        </nav>
      )}
    </div>
  );
}
