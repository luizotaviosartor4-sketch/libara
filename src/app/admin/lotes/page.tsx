import type { Metadata } from "next";
import Link from "next/link";
import { AlertTriangle, ArrowRight, BadgeCheck, Boxes, CircleCheckBig, ClipboardList, type LucideIcon } from "lucide-react";
import { Badge, ButtonLink, Card, HeroArt, RollingNumber } from "@/components/ui";
import { SearchBox } from "@/components/ui/search-box";
import { ShelfScene } from "@/components/ui/shelf-scene";
import { can, requireStaff } from "@/lib/auth/session";
import { searchTerm } from "@/lib/crm/leads";
import { EVIDENCE, LOT_STATUS, lotQty, type Evidence, type LotStatus } from "@/lib/lots";
import { createClient } from "@/lib/supabase/server";
import { cn, formatBRL } from "@/lib/utils/format";
import { FilterSelect } from "../funil/filter-select";
import { categoryOptions, categoryTree, withDescendants } from "../produtos/options";
import { INSIGHT_COLUMNS, loadInsights } from "./insights";
import { ScoreBadge } from "./match-parts";

export const metadata: Metadata = { title: "Lotes e calculadora" };

const PAGE_SIZE = 24;
const PATH = "/admin/lotes";
const STATUS = [...Object.entries(LOT_STATUS).map(([id, s]) => ({ id, name: s.label })), { id: "atencao", name: "Precisa de atenção" }];
const PROOF = Object.entries(EVIDENCE).map(([id, e]) => ({ id, name: e.label }));
type Summary = { total: number; review: number; approved: number; published: number; published_value: number; attention: number };

export default async function LotsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const session = await requireStaff("lots.read");
  const sp = await searchParams;
  const one = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string).trim() : "");
  const q = one("q").slice(0, 80);
  const status = STATUS.find((s) => s.id === one("situacao"))?.id ?? "";
  const proof = PROOF.find((s) => s.id === one("comprovacao"))?.id ?? "";
  const page = Math.max(1, Math.trunc(Number(one("pagina"))) || 1);
  const writes = can(session, "lots.write");
  const supabase = await createClient();
  const categories = await categoryTree(supabase);
  const category = categories.find((c) => c.id === one("categoria"))?.id ?? "";

  let list = supabase.from("v_lots").select(`${INSIGHT_COLUMNS}, number, title, unit, status, total_value, city, supplier_name, cover`, { count: "exact" });
  if (status === "atencao") list = list.in("status", ["published", "reserved"]).filter("blockers", "neq", "{}");
  else if (status) list = list.eq("status", status);
  if (proof) list = list.eq("evidence", proof);
  if (category) list = list.in("category_id", withDescendants(categories, category));
  for (const word of searchTerm(q).split("%").filter(Boolean).slice(0, 8)) list = list.like("search", `%${word}%`);
  const [{ data, count, error }, summary] = await Promise.all([
    list.order("status_at", { ascending: false }).order("id").range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1),
    supabase.rpc("lots_summary"),
  ]);
  // PGRST103: página além do fim (ex.: link antigo). Mostra vazio em vez de erro.
  if (error && error.code !== "PGRST103") throw new Error(error.message);
  if (summary.error) throw new Error(summary.error.message);

  const s = summary.data as Summary;
  const items = data ?? [];
  const covers = items.map((l) => l.cover).filter((c): c is string => Boolean(c));
  const [links, insights] = await Promise.all([
    covers.length ? supabase.storage.from("lots").createSignedUrls(covers, 3600).then((r) => r.data ?? []) : [],
    loadInsights(supabase, items.filter((l) => !["sold", "closed"].includes(l.status!))),
  ]);
  const photo = new Map(links.map((l) => [l.path, l.signedUrl]));
  const filtered = Boolean(q || status || proof || category);
  const pages = Math.max(1, Math.ceil((count ?? 0) / PAGE_SIZE));
  const filters = { ...(status && { situacao: status }), ...(proof && { comprovacao: proof }), ...(category && { categoria: category }) };
  const pageHref = (n: number) => `${PATH}?${new URLSearchParams({ ...filters, ...(q && { q }), pagina: String(n) })}`;
  const shown = count ?? 0;

  return (
    <div className="space-y-5">
      <section className="hero">
        <HeroArt />
        <div className="stagger-list relative">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <h1 className="text-3xl font-bold leading-tight sm:text-4xl">Lotes</h1>
              <p className="mt-1.5 max-w-md text-sm text-navy-100">{s.total ? `${shown.toLocaleString("pt-BR")} ${shown === 1 ? "lote" : "lotes"}${filtered ? (shown === 1 ? " encontrado" : " encontrados") : ""}` : "Mercadoria parada que os fornecedores querem vender."}</p>
            </div>
            <div className="flex flex-wrap gap-2">
              {writes && s.total > 0 && <ButtonLink href={`${PATH}/novo`}>Novo lote</ButtonLink>}
              {writes && <ButtonLink href={`${PATH}/importar`} variant="outlineInverted">Importar planilha</ButtonLink>}
              <ButtonLink href={`${PATH}/calculadora`} variant="outlineInverted">Calculadora</ButtonLink>
            </div>
          </div>
          {s.total > 0 && (
            <div className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-[minmax(0,2fr)_repeat(3,minmax(0,1fr))]">
              <div className="col-span-2 lg:col-span-1"><SearchBox path={PATH} params={filters} q={q} label="Buscar lote" placeholder="Nome, marca, cidade ou número" /></div>
              <FilterSelect path={PATH} name="situacao" label="Situação" all="Todas" value={status} options={STATUS} />
              <FilterSelect path={PATH} name="comprovacao" label="Estoque" all="Todos" value={proof} options={PROOF} />
              {categories.length > 0 && <div className="col-span-2 lg:col-span-1"><FilterSelect path={PATH} name="categoria" label="Categoria" all="Todas" value={category} options={categoryOptions(categories)} /></div>}
            </div>
          )}
        </div>
      </section>

      {s.total > 0 && (
        <div className="lift stagger-list grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Tile icon={ClipboardList} label="Para analisar" value={s.review} filter="review" current={status} alert={s.review > 0} />
          <Tile icon={BadgeCheck} label="Aprovados, fora do ar" value={s.approved} filter="approved" current={status} />
          <Tile icon={CircleCheckBig} label="Publicados" value={s.published} note={s.published ? `${formatBRL(s.published_value)} no preço pedido` : undefined} filter="published" current={status} />
          <Tile icon={AlertTriangle} label="Precisam de atenção" value={s.attention} note={s.attention ? "Prazo ou estoque" : undefined} filter="atencao" current={status} alert={s.attention > 0} />
        </div>
      )}

      {!items.length ? (
        <Card key={`vazio-${filtered}`} className="overflow-hidden px-6 pb-9 pt-7 text-center">
          <ShelfScene className="mx-auto w-56" />
          <div className="stagger-list">
            <h2 className="mt-4 text-lg font-semibold text-navy-950">{filtered || page > 1 ? "Nenhum lote com esses filtros" : "Nenhum lote cadastrado"}</h2>
            <p className="mx-auto mt-1.5 max-w-sm text-sm leading-relaxed text-neutral-600">{filtered || page > 1 ? "Mude a busca ou os filtros." : "Lote é a mercadoria parada de um fornecedor: excesso, fora de linha ou de pouca saída."}</p>
            {filtered || page > 1 ? <ButtonLink href={PATH} variant="outline" className="mt-5">Ver todos</ButtonLink> : writes && <ButtonLink href={`${PATH}/novo`} className="mt-5">Cadastrar lote</ButtonLink>}
          </div>
        </Card>
      ) : (
        <ul key={`${q}-${status}-${proof}-${category}-${page}`} className="stagger-list grid grid-cols-1 gap-3 lg:grid-cols-2">
          {items.map((l) => {
            const st = LOT_STATUS[l.status as LotStatus], ev = EVIDENCE[l.evidence as Evidence], url = l.cover && photo.get(l.cover);
            const stuck = ["published", "reserved"].includes(l.status!) && l.blockers!.length > 0;
            return (
              <li key={l.id}>
                <Link href={`${PATH}/${l.id}`} className="group flex h-full items-start gap-4 rounded-2xl border border-neutral-200/80 bg-white p-4 shadow-card transition duration-300 hover:-translate-y-0.5 hover:shadow-lg active:scale-[0.99]">
                  <span className="grid h-20 w-20 shrink-0 place-items-center overflow-hidden rounded-xl bg-neutral-100 text-neutral-500">
                    {url ? <img src={url} alt="" loading="lazy" decoding="async" className="h-full w-full object-cover" /> : <Boxes aria-hidden className="h-7 w-7" />}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-start justify-between gap-2"><h2 className="line-clamp-2 min-w-0 break-words text-sm font-semibold leading-snug text-navy-950">{l.title}</h2><ArrowRight aria-hidden className="mt-0.5 h-4 w-4 shrink-0 text-neutral-400 transition group-hover:translate-x-1" /></span>
                    <span className="mt-1 block text-sm tabular-nums text-neutral-900">{lotQty(l.quantity, l.unit!)}{l.asking_price !== null && <> · <span className="font-semibold text-navy-950">{formatBRL(l.asking_price)}</span> cada</>}</span>
                    <span className="mt-0.5 block break-words text-xs text-neutral-600">{[l.number, l.supplier_name, l.city && [l.city, l.state].filter(Boolean).join(" / ")].filter(Boolean).join(" · ")}</span>
                    <span className="mt-2 flex flex-wrap gap-1.5"><Badge tone={st.tone}>{st.label}</Badge><Badge tone={ev.tone}>{ev.label}</Badge>{insights.has(l.id!) && <ScoreBadge score={insights.get(l.id!)!.score} />}</span>
                    {stuck && <span className="mt-1.5 block text-xs font-medium text-amber-800">{l.blockers![0]}</span>}
                  </span>
                </Link>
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

function Tile({ icon: Icon, label, value, note, filter, current, alert }: { icon: LucideIcon; label: string; value: number; note?: string; filter: string; current: string; alert?: boolean }) {
  return (
    <Link href={`${PATH}?situacao=${filter}`} className="block h-full rounded-[var(--radius-card)]">
      <Card className={cn("group h-full p-4 transition duration-200 hover:-translate-y-0.5 hover:shadow-lg active:scale-[0.97]", current === filter && "ring-2 ring-accent-600")}>
        <span aria-hidden className={cn("grid h-9 w-9 place-items-center rounded-xl transition-transform duration-300 group-hover:-rotate-12", alert ? "bg-accent-500 text-navy-950" : "bg-neutral-100 text-neutral-700")}><Icon className="h-5 w-5" /></span>
        <p className="mt-3 text-3xl font-semibold tabular-nums tracking-tight text-navy-950"><RollingNumber value={value} /></p>
        <p className="text-sm text-neutral-600">{label}</p>
        {note && <p className="mt-0.5 text-xs text-neutral-600">{note}</p>}
      </Card>
    </Link>
  );
}
