import Link from "next/link";
import { ArrowRight, BadgePercent, Boxes, PackageCheck, TrendingUp } from "lucide-react";
import { ButtonLink } from "@/components/ui";
import { ProductGrid } from "@/components/store/product-card";
import {
  catalogByIds, favoriteIds, getCategoryTree, getViewer, pricesFor, searchCatalog, type CatalogItem,
} from "@/lib/catalog";
import { createClient } from "@/lib/supabase/server";

/*
 * Página inicial: vitrines alimentadas pelo catálogo real (nenhum produto fictício).
 * Uma vitrine sem produtos simplesmente não aparece.
 */
export default async function HomePage() {
  const [{ session, viewer }, categories] = await Promise.all([getViewer(), getCategoryTree()]);
  const supabase = await createClient();

  const [offers, featured, launches, bestRaw, recRaw] = await Promise.all([
    searchCatalog({ offers: true, inStock: true, limit: 8 }),
    searchCatalog({ featured: true, limit: 8 }),
    searchCatalog({ isNew: true, sort: "newest", limit: 8 }),
    supabase.rpc("catalog_best_sellers", { p_limit: 8, p_days: 90 }),
    viewer === "approved" ? supabase.rpc("recommended_for_me", { p_limit: 8 }) : Promise.resolve({ data: [] }),
  ]);

  const [bestSellers, recommended] = await Promise.all([
    catalogByIds(((bestRaw.data ?? []) as { product_id: string }[]).map((r) => r.product_id)),
    catalogByIds(((recRaw.data ?? []) as unknown[]).map((r) => (typeof r === "string" ? r : (r as { recommended_for_me: string }).recommended_for_me))),
  ]);

  const shelves: { title: string; subtitle: string; href: string; items: CatalogItem[] }[] = [
    { title: "Recomendados para você", subtitle: "Com base no que a sua empresa compra e favorita", href: "/produtos", items: recommended },
    { title: "Ofertas", subtitle: "Promoções ativas para a sua empresa", href: "/produtos?ofertas=1", items: offers.items },
    { title: "Destaques", subtitle: "Seleção da equipe LIBARA", href: "/produtos?ordem=featured", items: featured.items },
    { title: "Mais vendidos", subtitle: "O que os lojistas mais compraram nos últimos 90 dias", href: "/produtos?ordem=best_selling", items: bestSellers },
    { title: "Lançamentos", subtitle: "Novidades no catálogo", href: "/produtos?lancamentos=1", items: launches.items },
  ].filter((s) => s.items.length > 0);

  const allIds = shelves.flatMap((s) => s.items.map((i) => i.id));
  const [prices, favorites] = await Promise.all([pricesFor(allIds, viewer), favoriteIds(viewer)]);
  const firstName = session?.profile.full_name?.split(" ")[0];

  return (
    <>
      {viewer === "approved" ? (
        <section className="border-b border-neutral-200 bg-navy-950 text-white">
          <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 py-8 sm:px-6">
            <div>
              <p className="text-sm text-navy-200">Olá{firstName ? `, ${firstName}` : ""}</p>
              <h1 className="mt-1 text-2xl font-semibold tracking-tight">
                {session?.customer?.trade_name || session?.customer?.legal_name}
                {session?.customer?.tier && <span className="ml-3 align-middle text-sm font-medium text-accent-400">Nível {session.customer.tier.name}</span>}
              </h1>
            </div>
            <ButtonLink href="/produtos" size="lg">Ver catálogo completo</ButtonLink>
          </div>
        </section>
      ) : (
        <section className="relative overflow-hidden bg-navy-950 text-white">
          <div aria-hidden className="pointer-events-none absolute inset-0"
            style={{ background: "radial-gradient(55% 60% at 85% 0%, rgba(103,224,145,.18), transparent 65%), radial-gradient(40% 50% at 0% 100%, rgba(255,255,255,.05), transparent 70%)" }} />
          <div className="relative mx-auto max-w-7xl px-4 py-16 sm:px-6 sm:py-24">
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-accent-400">Distribuidora B2B · marca própria</p>
            <h1 className="mt-4 max-w-3xl text-4xl font-semibold leading-[1.1] tracking-tight sm:text-5xl animate-fade-up">
              Tecnologia para o seu estoque, com preço de distribuidora.
            </h1>
            <p className="mt-5 max-w-2xl text-lg text-navy-100">
              Fones, carregadores, cabos, caixas de som e acessórios para celular. Compre online, reponha
              seu estoque com facilidade e amplie sua margem de revenda.
            </p>
            <div className="mt-9 flex flex-wrap gap-3">
              {viewer === "visitor" ? (
                <>
                  <ButtonLink href="/cadastro" size="lg">Cadastrar minha empresa</ButtonLink>
                  <ButtonLink href="/entrar" size="lg" variant="outline" className="border-navy-600 bg-transparent text-white hover:border-navy-500 hover:bg-navy-900">
                    Já sou cliente
                  </ButtonLink>
                </>
              ) : (
                <ButtonLink href="/produtos" size="lg">Ver catálogo</ButtonLink>
              )}
            </div>
          </div>
        </section>
      )}

      {categories.length > 0 && (
        <section className="mx-auto max-w-7xl px-4 pt-12 sm:px-6">
          <h2 className="text-xl font-semibold tracking-tight text-navy-950">Categorias</h2>
          <ul className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            {categories.map((c) => (
              <li key={c.id}>
                <Link href={`/produtos?categoria=${c.slug}`}
                  className="group flex h-24 items-end justify-between rounded-xl border border-neutral-200 bg-neutral-50 p-4 text-sm font-medium text-navy-900 transition-colors hover:border-accent-200 hover:bg-accent-50">
                  {c.name}
                  <ArrowRight className="h-4 w-4 text-neutral-300 transition-colors group-hover:text-accent-700" />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      {shelves.map((s) => (
        <section key={s.title} className="mx-auto max-w-7xl px-4 pt-12 sm:px-6">
          <div className="mb-5 flex items-end justify-between gap-4">
            <div>
              <h2 className="text-xl font-semibold tracking-tight text-navy-950">{s.title}</h2>
              <p className="mt-1 text-sm text-neutral-500">{s.subtitle}</p>
            </div>
            <Link href={s.href} className="shrink-0 text-sm font-medium text-accent-700 hover:text-accent-600">Ver todos</Link>
          </div>
          <ProductGrid items={s.items} prices={prices} viewer={viewer} favorites={favorites} />
        </section>
      ))}

      {shelves.length === 0 && (
        <section className="mx-auto max-w-7xl px-4 pt-12 sm:px-6">
          <p className="rounded-xl border border-dashed border-neutral-300 p-10 text-center text-sm text-neutral-500">
            O catálogo está sendo preparado. Em breve os produtos aparecem aqui.
          </p>
        </section>
      )}

      <section className="mt-16 border-y border-neutral-200 bg-neutral-50">
        <div className="mx-auto grid max-w-7xl gap-8 px-4 py-16 sm:grid-cols-2 sm:px-6 lg:grid-cols-4">
          {[
            { icon: BadgePercent, title: "Preços para lojistas", text: "Condições por nível de cliente, descontos por quantidade e promoções exclusivas." },
            { icon: Boxes, title: "Reposição simples", text: "Monte o pedido online, acompanhe cada etapa e repita compras pelo histórico." },
            { icon: TrendingUp, title: "Margem de revenda", text: "Produtos com preço competitivo para você revender com melhor margem." },
            { icon: PackageCheck, title: "Marca própria", text: "Linha LIBARA de acessórios tecnológicos com padrão de qualidade." },
          ].map(({ icon: Icon, title, text }) => (
            <div key={title}>
              <Icon className="h-6 w-6 text-accent-700" />
              <h3 className="mt-3 font-semibold text-navy-950">{title}</h3>
              <p className="mt-1.5 text-sm leading-relaxed text-neutral-600">{text}</p>
            </div>
          ))}
        </div>
      </section>
    </>
  );
}
