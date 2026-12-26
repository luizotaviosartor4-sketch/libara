import type { Metadata } from "next";
import Link from "next/link";
import { CalendarClock, CalendarPlus, CalendarX, ChevronDown, SlidersHorizontal, Target, type LucideIcon } from "lucide-react";
import { ButtonLink, Card, HeroArt, RollingNumber, StoreScene } from "@/components/ui";
import { SearchBox } from "@/components/ui/search-box";
import { can, requireStaff } from "@/lib/auth/session";
import { CONTACT_FILTERS, endOfToday, LEAD_RATINGS, searchTerm, type ContactFilter } from "@/lib/crm/leads";
import { createClient } from "@/lib/supabase/server";
import { cn, formatBRL, formatPhone } from "@/lib/utils/format";
import { UF } from "@/lib/validation/uf";
import { Avatar } from "../clientes/parts";
import { FilterSelect } from "../funil/filter-select";
import { NextContact, RatingBadge, StageBadge } from "./badges";
import { leadOptions } from "./options";

export const metadata: Metadata = { title: "Aquisição de lojistas" };

const PATH = "/admin/aquisicao";
const PAGE_SIZE = 24;
const FILTERS = ["q", "etapa", "classe", "segmento", "responsavel", "estado", "contato"] as const;
type Filters = Record<(typeof FILTERS)[number], string>;
const isUuid = (v: string) => /^[0-9a-f-]{36}$/i.test(v);

export default async function LeadsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const session = await requireStaff("crm.read");
  const sp = await searchParams;
  const one = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string).trim() : "");
  const f = Object.fromEntries(FILTERS.map((k) => [k, one(k)])) as Filters;
  const page = Math.max(1, Math.trunc(Number(one("pagina"))) || 1);
  const writes = can(session, "crm.write");
  const supabase = await createClient();
  const now = new Date().toISOString();
  const today = endOfToday().toISOString();

  let query = supabase.from("v_leads").select("*", { count: "exact" });
  // Sem etapa escolhida, mostra só os leads em aberto.
  if (!f.etapa) query = query.eq("status", "open");
  else if (f.etapa !== "todas") query = query.eq("stage_code", f.etapa);
  if (f.classe === "sem") query = query.is("rating", null);
  else if ((LEAD_RATINGS as readonly string[]).includes(f.classe)) query = query.eq("rating", f.classe as "A" | "B" | "C");
  if (isUuid(f.segmento)) query = query.eq("segment_id", f.segmento);
  if (f.responsavel === "sem") query = query.is("owner_id", null);
  else if (isUuid(f.responsavel)) query = query.eq("owner_id", f.responsavel);
  if (f.estado) query = query.eq("state", f.estado);
  if (f.contato === "overdue") query = query.lt("next_contact_at", now);
  if (f.contato === "today") query = query.lte("next_contact_at", today);
  if (f.contato === "none") query = query.is("next_contact_at", null);
  const term = searchTerm(f.q);
  if (term) query = query.like("search", `%${term}%`);

  const open = () => supabase.from("v_leads").select("id", { count: "exact", head: true }).eq("status", "open");
  const [list, options, stages, total, overdue, due, unset] = await Promise.all([
    query.order("next_contact_at", { ascending: true, nullsFirst: false }).order("created_at", { ascending: false }).order("id")
      .range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1),
    leadOptions({ segment: f.segmento, owner: f.responsavel }),
    supabase.from("pipeline_stages").select("code, name").order("sort_order"),
    open(), open().lt("next_contact_at", now), open().gte("next_contact_at", now).lte("next_contact_at", today), open().is("next_contact_at", null),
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
  const more = (["segmento", "responsavel", "estado", "contato"] as const).filter((k) => f[k]).length;
  const shortcut = (k: ContactFilter) => `${PATH}?contato=${k}`;

  return (
    <div className="space-y-5">
      <section className="hero">
        <HeroArt />
        <div className="stagger-list relative">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <h1 className="max-w-[17rem] text-3xl font-bold leading-tight sm:max-w-none sm:text-4xl">Aquisição de lojistas</h1>
              <p className="mt-1.5 text-sm text-navy-100">
                {filtered ? `${count.toLocaleString("pt-BR")} ${count === 1 ? "lead encontrado" : "leads encontrados"}` : "Lojas em prospecção e os próximos contatos."}
              </p>
            </div>
            {writes && (
              <div className="flex flex-wrap gap-2">
                <ButtonLink href={`${PATH}/novo`}>Novo lead</ButtonLink>
                <ButtonLink href={`${PATH}/prospectar`} variant="outlineInverted">Prospectar</ButtonLink>
                <ButtonLink href={`${PATH}/importar`} variant="outlineInverted">Importar planilha</ButtonLink>
              </div>
            )}
          </div>
          <div className="mt-5 grid max-w-4xl grid-cols-2 gap-3 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)]">
            <div className="col-span-2 lg:col-span-1"><SearchBox path={PATH} params={params} q={f.q} label="Buscar leads" placeholder="Loja, telefone, cidade ou produto" /></div>
            <FilterSelect path={PATH} name="etapa" label="Etapa" all="Em aberto" value={f.etapa} options={[{ id: "todas", name: "Todas" }, ...stages.data!.map((s) => ({ id: s.code, name: s.name }))]} />
            <FilterSelect path={PATH} name="classe" label="Classificação" all="Todas" value={f.classe} options={[...LEAD_RATINGS.map((r) => ({ id: r, name: `Classe ${r}` })), { id: "sem", name: "Sem classificação" }]} />
          </div>
          <details open={more > 0} className="group mt-3 max-w-4xl">
            <summary className="flex w-fit cursor-pointer list-none items-center gap-2 rounded-xl py-2 text-sm font-medium text-navy-100 hover:text-white [&::-webkit-details-marker]:hidden">
              <SlidersHorizontal aria-hidden className="h-4 w-4 text-accent-500" />Mais filtros{more > 0 && ` (${more})`}
              <ChevronDown aria-hidden className="h-4 w-4 transition duration-300 group-open:rotate-180" />
            </summary>
            <div className="mt-2 grid grid-cols-2 gap-3 group-open:animate-enter lg:grid-cols-4">
              <FilterSelect path={PATH} name="segmento" label="Segmento" all="Todos" value={f.segmento} options={options.segments} />
              <FilterSelect path={PATH} name="responsavel" label="Responsável" all="Todos" value={f.responsavel} options={[...options.team, { id: "sem", name: "Sem responsável" }]} />
              <FilterSelect path={PATH} name="estado" label="Estado" all="Todos" value={f.estado} options={UF.map((u) => ({ id: u, name: u }))} />
              <FilterSelect path={PATH} name="contato" label="Próximo contato" all="Qualquer" value={f.contato} options={(Object.keys(CONTACT_FILTERS) as ContactFilter[]).map((k) => ({ id: k, name: CONTACT_FILTERS[k] }))} />
            </div>
          </details>
        </div>
      </section>

      <div className="lift stagger-list grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat icon={Target} label="Leads em aberto" value={total.count!} href={PATH} on={!filtered} />
        <Stat icon={CalendarX} label="Contatos atrasados" value={overdue.count!} href={shortcut("overdue")} on={f.contato === "overdue"} alert />
        <Stat icon={CalendarClock} label="Ainda para hoje" value={due.count!} href={shortcut("today")} on={f.contato === "today"} />
        <Stat icon={CalendarPlus} label="Sem próximo contato" value={unset.count!} href={shortcut("none")} on={f.contato === "none"} />
      </div>

      {!leads.length ? (
        <Card key={`vazio-${filtered}`} className="overflow-hidden px-6 pb-9 pt-7 text-center">
          <StoreScene className="mx-auto w-52" />
          <div className="stagger-list">
            <h2 className="mt-4 text-lg font-semibold text-navy-950">{filtered || page > 1 ? "Nenhum lead com esses filtros" : "Nenhum lead em aberto"}</h2>
            <p className="mx-auto mt-1.5 max-w-sm text-sm leading-relaxed text-neutral-600">{filtered || page > 1 ? "Mude a busca ou os filtros." : "Cadastre uma loja ou traga sua lista de uma planilha."}</p>
            {filtered || page > 1 ? <ButtonLink href={PATH} variant="outline" className="mt-5">Limpar filtros</ButtonLink> : writes && (
              <div className="mt-5 flex flex-wrap justify-center gap-3">
                <ButtonLink href={`${PATH}/novo`}>Cadastrar lead</ButtonLink>
                <ButtonLink href={`${PATH}/importar`} variant="outline">Importar planilha</ButtonLink>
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
                  <Avatar name={l.company_name ?? ""} />
                  <div className="min-w-0 flex-1">
                    <p className="break-words text-base font-semibold leading-snug text-navy-950">{l.company_name}</p>
                    <p className="mt-0.5 break-words text-neutral-600">{[[l.city, l.state].filter(Boolean).join(" / "), l.segment_name].filter(Boolean).join(" · ") || "Cidade não informada"}</p>
                    <p className="break-words text-neutral-600">{[l.contact_name, l.whatsapp || l.phone ? formatPhone((l.whatsapp ?? l.phone)!) : null].filter(Boolean).join(" · ") || "Sem contato informado"}</p>
                    <p className="mt-2.5 flex flex-wrap items-center gap-1.5"><StageBadge code={l.stage_code} name={l.stage_name} />{l.rating && <RatingBadge rating={l.rating} />}</p>
                    <div className="mt-3 flex flex-wrap items-end justify-between gap-x-4 gap-y-1 border-t border-neutral-100 pt-3">
                      <p><span className="block text-xs text-neutral-600">Próximo contato</span><NextContact at={l.next_contact_at} /></p>
                      {l.purchase_potential !== null && <p className="font-semibold tabular-nums text-navy-950">{formatBRL(l.purchase_potential)}<span className="text-xs font-normal text-neutral-600"> por mês</span></p>}
                    </div>
                    <p className="mt-1.5 text-xs text-neutral-600">{l.owner_name ? `Responsável: ${l.owner_name}` : "Sem responsável"}</p>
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

function Stat({ icon: Icon, label, value, href, on, alert }: { icon: LucideIcon; label: string; value: number; href: string; on?: boolean; alert?: boolean }) {
  return (
    <Link href={href} className="block h-full rounded-[var(--radius-card)]">
      <Card className={cn("group h-full p-4 transition duration-200 hover:-translate-y-0.5 hover:shadow-lg active:scale-[0.97]", on && "ring-2 ring-accent-600")}>
        <span aria-hidden className={cn("grid h-9 w-9 place-items-center rounded-xl transition-transform duration-300 group-hover:-rotate-12", alert && value > 0 ? "bg-accent-500 text-navy-950" : "bg-neutral-100 text-neutral-700")}><Icon className="h-[1.125rem] w-[1.125rem]" /></span>
        <p className="mt-3 text-3xl font-semibold tabular-nums tracking-tight text-navy-950"><RollingNumber value={value} /></p>
        <p className="mt-0.5 text-sm text-neutral-600">{label}</p>
      </Card>
    </Link>
  );
}
