import type { Metadata } from "next";
import Link from "next/link";
import { Badge, ButtonLink, Card, HeroArt } from "@/components/ui";
import { SearchBox } from "@/components/ui/search-box";
import { ShelfScene } from "@/components/ui/shelf-scene";
import { can, requireStaff } from "@/lib/auth/session";
import { searchTerm } from "@/lib/crm/leads";
import { formatQty, unitLabel } from "@/lib/products";
import { createClient } from "@/lib/supabase/server";
import { formatBRL } from "@/lib/utils/format";
import { FilterSelect } from "../funil/filter-select";
import { seesCost } from "./access";
import { categoryOptions, categoryTree, withDescendants } from "./options";
import { marginText, marginTone, ProductPhoto } from "./parts";

export const metadata: Metadata = { title: "Produtos" };

const PAGE_SIZE = 24;
const PATH = "/admin/produtos";

export default async function ProductsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const session = await requireStaff("products.read");
  const sp = await searchParams;
  const one = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string).trim() : "");
  const q = one("q").slice(0, 80);
  const category = /^[0-9a-f-]{36}$/i.test(one("categoria")) ? one("categoria") : "";
  const costs = seesCost(session);
  const writes = can(session, "products.write");
  const SHOW = [
    { id: "sem-foto", name: "Sem foto" },
    ...(costs ? [{ id: "sem-custo", name: "Sem custo" }, { id: "sem-lucro", name: "Sem lucro" }] : []),
    { id: "inativos", name: "Inativos" },
  ];
  const show = SHOW.find((s) => s.id === one("mostrar"))?.id ?? "";
  const page = Math.max(1, Math.trunc(Number(one("pagina"))) || 1);
  const supabase = await createClient();
  const tree = await categoryTree(supabase, category);

  let list = supabase.from("v_products").select("id, sku, name, category_name, base_price, margin, unit, available_quantity, cover", { count: "exact" }).eq("active", show !== "inativos");
  if (category) list = list.in("category_id", withDescendants(tree, category));
  if (show === "sem-foto") list = list.is("cover", null);
  if (show === "sem-custo") list = list.is("cost", null);
  if (show === "sem-lucro") list = list.lte("margin", 0);
  // Cada palavra pode estar em qualquer lugar: "tenis preto" acha "Tênis casual preto".
  for (const word of searchTerm(q).split("%").filter(Boolean).slice(0, 8)) list = list.like("search", `%${word}%`);
  const active = () => supabase.from("v_products").select("id", { count: "exact", head: true }).eq("active", true);
  const [{ data, count, error }, total, noCost] = await Promise.all([
    list.order("name").order("id").range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1), active(), costs ? active().is("cost", null) : null,
  ]);
  // PGRST103: página além do fim (ex.: link antigo). Mostra vazio em vez de erro.
  if (error && error.code !== "PGRST103") throw new Error(error.message);
  if (total.error || noCost?.error) throw new Error((total.error ?? noCost!.error)!.message);

  const products = data ?? [];
  const filtered = Boolean(q || category || show);
  const pages = Math.max(1, Math.ceil((count ?? 0) / PAGE_SIZE));
  const filters = { ...(category && { categoria: category }), ...(show && { mostrar: show }) };
  const pageHref = (n: number) => `${PATH}?${new URLSearchParams({ ...filters, ...(q && { q }), pagina: String(n) })}`;
  const plural = (n: number, a: string, b: string) => `${n.toLocaleString("pt-BR")} ${n === 1 ? a : b}`;
  const summary = filtered ? plural(count ?? 0, "produto encontrado", "produtos encontrados")
    : total.count ? [plural(total.count, "produto ativo", "produtos ativos"), noCost?.count ? `${noCost.count.toLocaleString("pt-BR")} sem custo` : ""].filter(Boolean).join(" · ")
    : "O que a LIBARA vende, com custo, preço e margem.";

  return (
    <div className="space-y-5">
      <section className="hero">
        <HeroArt />
        <div className="stagger-list relative">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <h1 className="text-3xl font-bold leading-tight sm:text-4xl">Produtos</h1>
              <p className="mt-1.5 text-sm text-navy-100">{summary}</p>
            </div>
            {writes && (
              <div className="flex flex-wrap gap-2">
                <ButtonLink href={`${PATH}/novo`}>Novo produto</ButtonLink>
                <ButtonLink href={`${PATH}/importar`} variant="outlineInverted">Importar</ButtonLink>
                <Link href="/admin/configuracoes/categorias" className="inline-flex h-10 items-center rounded-xl bg-white/10 px-4 text-sm font-medium ring-1 ring-inset ring-white/15 transition hover:bg-white/20 active:scale-95">Categorias</Link>
              </div>
            )}
          </div>
          <div className="mt-5 grid max-w-3xl grid-cols-2 gap-3 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)]">
            <div className="col-span-2 lg:col-span-1"><SearchBox path={PATH} params={filters} q={q} label="Buscar produtos" placeholder="Nome ou código" /></div>
            <FilterSelect path={PATH} name="categoria" label="Categoria" all="Todas" value={category} options={categoryOptions(tree)} />
            <FilterSelect path={PATH} name="mostrar" label="Mostrar" all="Ativos" value={show} options={SHOW} />
          </div>
        </div>
      </section>

      {!products.length ? (
        <Card key={`vazio-${filtered}`} className="overflow-hidden px-6 pb-9 pt-7 text-center">
          <ShelfScene className="mx-auto w-56" />
          <div className="stagger-list">
            <h2 className="mt-4 text-lg font-semibold text-navy-950">{filtered || page > 1 ? "Nenhum produto encontrado" : "Cadastre seu primeiro produto"}</h2>
            <p className="mx-auto mt-1.5 max-w-sm text-sm leading-relaxed text-neutral-600">
              {filtered || page > 1 ? "Mude a busca ou os filtros." : "Com custo e preço, a margem aparece na hora. Depois é só colocar as fotos."}
            </p>
            {filtered || page > 1 ? <ButtonLink href={PATH} variant="outline" className="mt-5">Limpar filtros</ButtonLink>
              : writes && <div className="mt-5 flex flex-wrap justify-center gap-3"><ButtonLink href={`${PATH}/novo`}>Cadastrar produto</ButtonLink><ButtonLink href={`${PATH}/importar`} variant="outline">Importar uma lista</ButtonLink></div>}
          </div>
        </Card>
      ) : (
        <ul key={`${q}-${category}-${show}-${page}`} className="stagger-list grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-4">
          {products.map((p) => (
            <li key={p.id}>
              <Link href={`${PATH}/${p.id}`} className="group flex h-full flex-col overflow-hidden rounded-2xl border border-neutral-200/80 bg-white shadow-card transition duration-300 hover:-translate-y-0.5 hover:shadow-lg active:scale-[0.98]">
                <ProductPhoto path={p.cover} alt="" />
                <span className="flex flex-1 flex-col p-3.5">
                  <span className="truncate text-xs text-neutral-600">{p.category_name ?? "Sem categoria"}</span>
                  <h2 className="mt-0.5 line-clamp-2 break-words text-sm font-semibold leading-snug text-navy-950">{p.name}</h2>
                  <span className="mt-auto pt-2.5 text-lg font-semibold leading-tight tabular-nums text-navy-950">{formatBRL(p.base_price)}<span className="text-xs font-normal text-neutral-600"> / {unitLabel(p.unit!)}</span></span>
                  {costs && <span className="mt-1.5"><Badge tone={p.margin === null ? "neutral" : marginTone(p.margin)}>{p.margin === null ? "Sem custo" : marginText(p.margin)}</Badge></span>}
                  <span className="mt-2 text-xs text-neutral-600">{(p.available_quantity ?? 0) > 0 ? `${formatQty(p.available_quantity, p.unit!)} em estoque` : "Sem estoque"}</span>
                </span>
              </Link>
            </li>
          ))}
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
