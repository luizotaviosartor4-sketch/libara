import type { Metadata } from "next";
import Link from "next/link";
import { X } from "lucide-react";
import { Card } from "@/components/ui";
import { ProductGrid } from "@/components/store/product-card";
import {
  SORTS, favoriteIds, getBrands, getCategoryTree, getViewer, pricesFor, searchCatalog,
  type CategoryNode, type SortKey,
} from "@/lib/catalog";
import { cn } from "@/lib/utils/format";

export const metadata: Metadata = { title: "Produtos" };

const PAGE_SIZE = 24;

type SP = {
  q?: string; categoria?: string; marca?: string; estoque?: string; ofertas?: string;
  lancamentos?: string; ordem?: string; pagina?: string;
};

export default async function CatalogPage({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const q = (sp.q ?? "").trim().slice(0, 100);
  const sort = (sp.ordem && sp.ordem in SORTS ? sp.ordem : undefined) as SortKey | undefined;
  const page = Math.max(1, Math.min(500, Number(sp.pagina) || 1));

  const [{ viewer }, categories, brands] = await Promise.all([getViewer(), getCategoryTree(), getBrands()]);
  const { items, total, error } = await searchCatalog({
    q,
    category: sp.categoria,
    brand: sp.marca,
    inStock: sp.estoque === "1",
    offers: sp.ofertas === "1",
    isNew: sp.lancamentos === "1",
    sort,
    limit: PAGE_SIZE,
    offset: (page - 1) * PAGE_SIZE,
  });
  const [prices, favorites] = await Promise.all([pricesFor(items.map((i) => i.id), viewer), favoriteIds(viewer)]);
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  const category = findCategory(categories, sp.categoria);
  const brand = brands.find((b) => b.slug === sp.marca);
  const title = q ? `Resultados para “${q}”` : sp.ofertas === "1" ? "Ofertas" : sp.lancamentos === "1" ? "Lançamentos" : category?.name ?? brand?.name ?? "Todos os produtos";

  /** Monta a URL mantendo os filtros atuais e trocando só o que foi pedido. */
  const href = (changes: Partial<SP>) => {
    const next = new URLSearchParams();
    const merged: SP = { ...sp, pagina: undefined, ...changes };
    for (const [k, v] of Object.entries(merged)) if (v) next.set(k, String(v));
    const s = next.toString();
    return s ? `/produtos?${s}` : "/produtos";
  };

  const chips = [
    q && { label: `Busca: ${q}`, href: href({ q: undefined }) },
    category && { label: category.name, href: href({ categoria: undefined }) },
    brand && { label: brand.name, href: href({ marca: undefined }) },
    sp.estoque === "1" && { label: "Em estoque", href: href({ estoque: undefined }) },
    sp.ofertas === "1" && { label: "Ofertas", href: href({ ofertas: undefined }) },
    sp.lancamentos === "1" && { label: "Lançamentos", href: href({ lancamentos: undefined }) },
  ].filter(Boolean) as { label: string; href: string }[];

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
      <nav aria-label="Trilha" className="text-xs text-neutral-500">
        <Link href="/" className="hover:text-navy-950">Início</Link> <span aria-hidden>/</span>{" "}
        <Link href="/produtos" className="hover:text-navy-950">Produtos</Link>
        {category && <> <span aria-hidden>/</span> {category.name}</>}
      </nav>

      <div className="mt-3 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-navy-950">{title}</h1>
          <p className="mt-1 text-sm text-neutral-500">
            {total.toLocaleString("pt-BR")} {total === 1 ? "produto" : "produtos"}
          </p>
        </div>
        <form className="flex items-center gap-2 text-sm" action="/produtos">
          {Object.entries(sp).filter(([k, v]) => v && k !== "ordem" && k !== "pagina").map(([k, v]) => (
            <input key={k} type="hidden" name={k} value={String(v)} />
          ))}
          <label htmlFor="ordem" className="text-neutral-500">Ordenar</label>
          <select id="ordem" name="ordem" defaultValue={sort ?? (q ? "relevance" : "featured")}
            className="h-9 rounded-lg border border-neutral-300 bg-white px-2 text-sm">
            {Object.entries(SORTS).filter(([k]) => q || k !== "relevance").map(([k, label]) => (
              <option key={k} value={k}>{label}</option>
            ))}
          </select>
          <button className="h-9 rounded-lg border border-neutral-300 px-3 hover:bg-neutral-50">Aplicar</button>
        </form>
      </div>

      {chips.length > 0 && (
        <div className="mt-4 flex flex-wrap gap-2">
          {chips.map((c) => (
            <Link key={c.label} href={c.href}
              className="inline-flex items-center gap-1 rounded-full border border-neutral-200 bg-neutral-50 px-3 py-1 text-xs text-neutral-700 hover:border-neutral-300">
              {c.label} <X className="h-3 w-3" aria-label="remover filtro" />
            </Link>
          ))}
          <Link href="/produtos" className="px-2 py-1 text-xs text-accent-700 hover:underline">Limpar tudo</Link>
        </div>
      )}

      <div className="mt-6 grid gap-8 lg:grid-cols-[240px_1fr]">
        <aside className="space-y-6 text-sm">
          <FilterGroup title="Categorias">
            <CategoryList nodes={categories} selected={sp.categoria} href={(slug) => href({ categoria: slug })} />
          </FilterGroup>
          {brands.length > 0 && (
            <FilterGroup title="Marcas">
              <ul className="space-y-1">
                {brands.map((b) => (
                  <li key={b.id}>
                    <FilterLink active={sp.marca === b.slug} href={href({ marca: sp.marca === b.slug ? undefined : b.slug })}>
                      {b.name}{b.is_own_brand && <span className="ml-1 text-[10px] uppercase text-accent-700">própria</span>}
                    </FilterLink>
                  </li>
                ))}
              </ul>
            </FilterGroup>
          )}
          <FilterGroup title="Mostrar">
            <ul className="space-y-1">
              <li><FilterLink active={sp.estoque === "1"} href={href({ estoque: sp.estoque === "1" ? undefined : "1" })}>Somente em estoque</FilterLink></li>
              <li><FilterLink active={sp.ofertas === "1"} href={href({ ofertas: sp.ofertas === "1" ? undefined : "1" })}>Ofertas</FilterLink></li>
              <li><FilterLink active={sp.lancamentos === "1"} href={href({ lancamentos: sp.lancamentos === "1" ? undefined : "1" })}>Lançamentos</FilterLink></li>
            </ul>
          </FilterGroup>
        </aside>

        <section aria-label="Resultados">
          {error ? (
            <Card className="p-6 text-sm text-red-700">Não foi possível carregar o catálogo agora. Tente novamente em instantes.</Card>
          ) : items.length === 0 ? (
            <Card className="p-10 text-center">
              <p className="font-medium text-navy-950">Nenhum produto encontrado</p>
              <p className="mt-1 text-sm text-neutral-500">Tente outra palavra, confira o SKU ou remova algum filtro.</p>
              <Link href="/produtos" className="mt-4 inline-block text-sm font-medium text-accent-700">Ver todos os produtos</Link>
            </Card>
          ) : (
            <>
              <ProductGrid items={items} prices={prices} viewer={viewer} favorites={favorites} />
              {totalPages > 1 && (
                <nav aria-label="Paginação" className="mt-8 flex items-center justify-center gap-4 text-sm">
                  {page > 1 ? <Link className="rounded-lg border border-neutral-300 px-3 py-1.5 hover:bg-neutral-50" href={href({ pagina: String(page - 1) })}>Anterior</Link> : <span />}
                  <span className="text-neutral-500">Página {page} de {totalPages}</span>
                  {page < totalPages ? <Link className="rounded-lg border border-neutral-300 px-3 py-1.5 hover:bg-neutral-50" href={href({ pagina: String(page + 1) })}>Próxima</Link> : <span />}
                </nav>
              )}
            </>
          )}
        </section>
      </div>
    </div>
  );
}

function findCategory(nodes: CategoryNode[], slug?: string): CategoryNode | undefined {
  if (!slug) return undefined;
  for (const n of nodes) {
    if (n.slug === slug) return n;
    const found = findCategory(n.children, slug);
    if (found) return found;
  }
  return undefined;
}

function FilterGroup({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div>
      <h2 className="mb-2 text-xs font-semibold uppercase tracking-wide text-neutral-500">{title}</h2>
      {children}
    </div>
  );
}

function FilterLink({ active, href, children }: { active: boolean; href: string; children: React.ReactNode }) {
  return (
    <Link href={href} aria-current={active ? "true" : undefined}
      className={cn("block rounded-md px-2 py-1 transition-colors", active ? "bg-accent-50 font-medium text-accent-700" : "text-neutral-700 hover:bg-neutral-100")}>
      {children}
    </Link>
  );
}

function CategoryList({ nodes, selected, href, depth = 0 }: {
  nodes: CategoryNode[]; selected?: string; href: (slug: string | undefined) => string; depth?: number;
}) {
  return (
    <ul className={cn("space-y-1", depth > 0 && "ml-3 border-l border-neutral-200 pl-2")}>
      {nodes.map((n) => (
        <li key={n.id}>
          <FilterLink active={selected === n.slug} href={href(selected === n.slug ? undefined : n.slug)}>{n.name}</FilterLink>
          {n.children.length > 0 && <CategoryList nodes={n.children} selected={selected} href={href} depth={depth + 1} />}
        </li>
      ))}
    </ul>
  );
}
