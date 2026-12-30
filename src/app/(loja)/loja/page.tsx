import type { Metadata } from "next";
import Link from "next/link";
import { BadgePercent, Heart, RotateCcw, X } from "lucide-react";
import { ProductPhoto } from "@/app/admin/produtos/parts";
import { Alert, ButtonLink, Card, HeroArt } from "@/components/ui";
import { SearchBox } from "@/components/ui/search-box";
import { ShelfScene } from "@/components/ui/shelf-scene";
import { FilterSheet } from "@/components/store/filter-sheet";
import { CARD_COLUMNS, ProductCard, type CardRow } from "@/components/store/product-card";
import { Shelf } from "@/components/store/shelf";
import { can, getSession } from "@/lib/auth/session";
import { searchTerm } from "@/lib/crm/leads";
import { categoryNodes, filterParams, readFilters, SORTS, type StoreCategory } from "@/lib/store";
import { isBuyer, loadBought, loadCart, loadFavorites, loadPrices, priceNote, storeIsOpen, type Price } from "@/lib/store-data";
import { createClient } from "@/lib/supabase/server";
import { cn } from "@/lib/utils/format";

export const metadata: Metadata = { title: "Loja", description: "Mercadorias para lojistas e revendedores de diferentes segmentos." };

const PAGE_SIZE = 24;
/** Até quantos milhares de produtos a ordem por preço alcança. */
const WHOLE_PARTS = 5;
/** Loja com poucos produtos dispensa prateleiras: tudo já cabe na lista. */
const SMALL_STORE = 8;
const NEW_DAYS = 45;

export default async function StorePage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const [session, open, sp] = await Promise.all([getSession(), storeIsOpen(), searchParams]);
  const staff = session?.profile.kind === "staff";
  if (!open && !staff) return <Closed logged={Boolean(session)} />;

  const one = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string).trim() : "");
  const q = one("q").slice(0, 80);
  const page = Math.max(1, Math.trunc(Number(one("pagina"))) || 1);
  const buyer = isBuyer(session);
  const supabase = await createClient();
  const [cats, cart] = await Promise.all([supabase.rpc("store_categories"), buyer ? loadCart() : null]);
  if (cats.error) throw new Error(cats.error.message);
  const tree = categoryNodes(cats.data as unknown as StoreCategory[]);
  const slug = one("categoria");
  const root = tree.find((c) => c.slug === slug || c.children.some((x) => x.slug === slug));
  const category = root?.slug === slug ? root : root?.children.find((x) => x.slug === slug);

  const f = readFilters(one);
  const narrowed = Object.keys(filterParams(f)).length > 0;
  const filtered = Boolean(q || category || narrowed);
  const home = !filtered && page === 1;
  const favorites = await loadFavorites(session);
  const query = () => {
    let list = supabase.from("v_catalog").select(CARD_COLUMNS, { count: "exact" });
    if (category) list = list.in("category_id", category.ids);
    if (f.marca) list = list.eq("brand_slug", f.marca);
    if (f.estoque) list = list.neq("availability", "out_of_stock");
    for (const word of searchTerm(q).split("%").filter(Boolean).slice(0, 8)) list = list.like("search_text", `%${word}%`);
    // "in_stock", "low_stock", "out_of_stock": em ordem, o que acabou fica no fim.
    if (f.ordem === "novos") list = list.order("created_at", { ascending: false });
    else if (f.ordem !== "nome") list = list.order("availability");
    return list.order("name").order("id");
  };
  // Preço, oferta e favoritos são de cada empresa, não da vitrine: nesses casos lê a lista inteira e ordena aqui.
  const byPrice = f.ordem === "preco" || f.ordem === "-preco";
  const whole = byPrice || f.oferta || f.favoritos;
  let products: CardRow[] = [], total = 0;
  let prices = new Map<string, Price>();
  if (whole) {
    for (let i = 0; i < WHOLE_PARTS; i++) {
      const { data, error } = await query().range(i * 1000, i * 1000 + 999);
      if (error && error.code !== "PGRST103") throw new Error(error.message);
      products.push(...(data ?? []));
      if ((data ?? []).length < 1000) break;
    }
    if (f.favoritos) products = products.filter((p) => favorites.has(p.id!));
    prices = await loadPrices(session, products);
    if (f.oferta) products = products.filter((p) => prices.get(p.id!)?.promo);
    if (byPrice) {
      const way = f.ordem === "preco" ? 1 : -1;
      const value = (p: CardRow) => prices.get(p.id!)?.value;
      // Sem preço fica no fim nas duas ordens.
      products.sort((x, y) => { const [a, b] = [value(x), value(y)]; return a === undefined ? (b === undefined ? 0 : 1) : b === undefined ? -1 : (a - b) * way; });
    }
    total = products.length;
    products = products.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  } else {
    const { data, count, error } = await query().range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1);
    if (error && error.code !== "PGRST103") throw new Error(error.message);
    products = data ?? [];
    total = count ?? 0;
  }

  const shelf = () => supabase.from("v_catalog").select(CARD_COLUMNS).neq("availability", "out_of_stock");
  const big = home && total > SMALL_STORE;
  const [facts, bought, fresh, featured] = await Promise.all([
    supabase.from("v_catalog").select("category_id, cover_image, brand_slug, brand_name").order("availability").order("name").limit(1000),
    home && buyer ? loadBought(session).then(async (ids) => {
      if (!ids.length) return [];
      const r = await shelf().in("id", ids);
      if (r.error) throw new Error(r.error.message);
      return r.data.sort((x, y) => ids.indexOf(x.id!) - ids.indexOf(y.id!));
    }) : [],
    big ? shelf().gte("created_at", new Date(Date.now() - NEW_DAYS * 86_400_000).toISOString()).order("created_at", { ascending: false }).order("name").limit(10) : null,
    big ? shelf().eq("is_featured", true).order("name").limit(10) : null,
  ]);
  for (const r of [facts, fresh, featured]) if (r?.error) throw new Error(r.error.message);
  const shelves = [
    { title: "Compre de novo", note: "Do que a sua empresa já pediu", href: "/conta/pedidos", items: bought },
    { title: "Destaques", items: featured?.data ?? [] },
    { title: "Novidades", href: "/loja?ordem=novos", items: fresh?.data ?? [] },
  ].filter((x) => x.items.length > 0);
  const extra = [...new Map(shelves.flatMap((x) => x.items).map((p) => [p.id!, p])).values()].filter((p) => !prices.has(p.id!));
  prices = new Map([...prices, ...await loadPrices(session, whole ? extra : [...new Map([...products, ...extra].map((p) => [p.id!, p])).values()])]);

  const cover = (ids: string[]) => facts.data!.find((x) => x.cover_image && ids.includes(x.category_id!))?.cover_image ?? null;
  const brands = [...new Map(facts.data!.flatMap((x) => (x.brand_slug ? [[x.brand_slug, x.brand_name!] as const] : []))).entries()].map(([slug, name]) => ({ slug, name })).sort((x, y) => x.name.localeCompare(y.name, "pt-BR"));
  const note = priceNote(session);
  const inCart = new Map(cart?.items.map((i) => [i.id, i.quantity]));
  const card = (p: CardRow) => <ProductCard key={p.id} p={p} price={prices.get(p.id!)} note={note} quantity={buyer ? inCart.get(p.id!) ?? 0 : undefined} favorite={favorites.has(p.id!)} />;

  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const base: Record<string, string> = { ...(q && { q }), ...(category && { categoria: category.slug }) };
  const active = filterParams(f);
  const href = (params: Record<string, string>) => `/loja?${new URLSearchParams(params)}`;
  const inCategory = (slug?: string) => href({ ...(q && { q }), ...(slug && { categoria: slug }), ...active });
  const tags = Object.keys(active).map((key) => ({
    key, label: key === "ordem" ? SORTS[f.ordem] : key === "estoque" ? "Só com estoque" : key === "oferta" ? "Em oferta" : key === "favoritos" ? "Meus favoritos" : brands.find((b) => b.slug === f.marca)?.name ?? f.marca,
    href: href({ ...base, ...Object.fromEntries(Object.entries(active).filter(([k]) => k !== key)) }),
  }));
  const first = session?.profile.full_name.split(" ")[0];
  const filterSheet = <FilterSheet value={f} base={base} brands={brands} buyer={buyer} prices={buyer || prices.size > 0} />;

  return (
    <div className="space-y-6">
      <section className="hero">
        <HeroArt />
        <div className="stagger-list relative">
          <h1 className="pr-10 text-3xl font-bold leading-tight sm:text-4xl">{buyer && first ? `Olá, ${first}` : "Loja LIBARA"}</h1>
          <p className="mt-1.5 max-w-md text-sm text-navy-100">{buyer ? "Escolha os produtos. Os preços já são os da sua empresa." : "Mercadorias de diferentes segmentos para a sua loja revender."}</p>
          <div className="mt-5 max-w-xl"><SearchBox path="/loja" params={{ ...(category && { categoria: category.slug }), ...active }} q={q} label="Buscar na loja" placeholder="O que a sua loja precisa?" recent="loja" /></div>
          {buyer && total + favorites.size > 0 && (
            <div className="-mx-5 mt-4 flex gap-2 overflow-x-auto px-5 py-0.5 [scrollbar-width:none] lg:-mx-9 lg:px-9 [&::-webkit-scrollbar]:hidden">
              {([["favoritos", "Favoritos", Heart], ["oferta", "Em oferta", BadgePercent]] as const).map(([key, label, Icon]) => (
                <Link key={key} href={f[key] ? href(base) : href({ [key]: "1" })} scroll={false} aria-current={f[key] ? "true" : undefined}
                  className={cn("flex h-11 shrink-0 items-center gap-2 rounded-full px-4 text-sm font-medium ring-1 ring-inset transition duration-200 active:scale-95", f[key] ? "bg-accent-500 text-navy-950 ring-accent-500" : "bg-white/10 text-white ring-white/15 hover:bg-white/20")}>
                  <Icon aria-hidden className={cn("h-4 w-4", !f[key] && "text-accent-500")} />{label}
                </Link>
              ))}
              <Link href="/conta/pedidos" className="flex h-11 shrink-0 items-center gap-2 rounded-full bg-white/10 px-4 text-sm font-medium text-white ring-1 ring-inset ring-white/15 transition duration-200 hover:bg-white/20 active:scale-95"><RotateCcw aria-hidden className="h-4 w-4 text-accent-500" />Comprar de novo</Link>
            </div>
          )}
          {!session && (
            <div className="mt-5 flex flex-wrap gap-2.5">
              <ButtonLink href="/cadastro">Cadastrar minha loja</ButtonLink>
              <ButtonLink href="/entrar?next=/loja" variant="outlineInverted">Já sou cliente</ButtonLink>
            </div>
          )}
        </div>
      </section>

      {staff && (
        <Alert tone={open ? "info" : "warning"} title={open ? "Prévia da equipe" : "A loja está fechada: só a equipe vê"}>
          {can(session, "products.read") ? "O preço mostrado é o de tabela. " : ""}Cada lojista aprovado vê o preço dele e compra por aqui.
          {can(session, "settings.write") && <> <Link href="/admin/configuracoes/loja" className="font-medium underline">{open ? "Configurar a loja" : "Abrir a loja"}</Link></>}
        </Alert>
      )}
      {session?.profile.kind === "supplier" && <Alert tone="info" title="Você entrou como fornecedor">A compra é para lojistas aprovados. Sua mercadoria está em <Link href="/fornecedor" className="font-medium underline">Meus lotes</Link>.</Alert>}
      {session?.profile.kind === "customer" && !buyer && <Alert tone="info" title={session.customer?.status === "pending" ? "Seu cadastro está em análise" : "Sua conta não pode comprar agora"}>{session.customer?.status === "pending" ? "Você já pode conhecer os produtos. Preços e pedidos são liberados com a aprovação." : <>Veja o motivo em <Link href="/conta" className="font-medium underline">Conta</Link>.</>}</Alert>}

      {tree.length > 0 && (home ? (
        <nav aria-label="Categorias">
          <ul className="-mx-4 flex snap-x scroll-px-4 gap-3 overflow-x-auto overscroll-x-contain px-4 py-1 [scrollbar-width:none] sm:-mx-8 sm:scroll-px-8 sm:px-8 [&::-webkit-scrollbar]:hidden">
            {tree.map((c) => (
              <li key={c.id} className="w-24 shrink-0 snap-start sm:w-28">
                <Link href={inCategory(c.slug)} scroll={false} className="group block text-center transition active:scale-95">
                  <ProductPhoto path={cover(c.ids)} alt="" className="rounded-[1.4rem] shadow-card ring-1 ring-neutral-200/80" />
                  <span className="mt-2 line-clamp-2 break-words text-[13px] font-medium leading-tight text-navy-950">{c.name}</span>
                  <span className="block text-xs tabular-nums text-neutral-600">{c.total} {c.total === 1 ? "produto" : "produtos"}</span>
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      ) : (
        <nav aria-label="Categorias" className="space-y-2">
          <Chips items={[{ key: "todas", label: "Tudo", href: inCategory(), on: !category }, ...tree.map((c) => ({ key: c.id, label: c.name, count: c.total, href: inCategory(c.slug), on: root?.id === c.id }))]} />
          {root && root.children.length > 0 && <Chips small items={root.children.map((c) => ({ key: c.id, label: c.name, count: c.total, href: inCategory(category?.id === c.id ? root.slug : c.slug), on: category?.id === c.id }))} />}
        </nav>
      ))}

      {shelves.map((x) => <Shelf key={x.title} title={x.title} note={x.note} href={x.href}>{x.items.map(card)}</Shelf>)}

      {!products.length ? (
        <>
          {narrowed && <Bar tags={tags}>{filterSheet}</Bar>}
          <Card className="overflow-hidden px-6 pb-9 pt-7 text-center">
            <ShelfScene className="mx-auto w-56" />
            <h2 className="mt-4 text-lg font-semibold text-navy-950">{f.favoritos && !favorites.size ? "Você ainda não tem favoritos" : filtered || page > 1 ? "Nenhum produto encontrado" : "As prateleiras estão sendo montadas"}</h2>
            <p className="mx-auto mt-1.5 max-w-sm text-sm leading-relaxed text-neutral-600">{f.favoritos && !favorites.size ? "Toque no coração de um produto para achar rápido na próxima compra." : filtered || page > 1 ? "Tente outra palavra, tire um filtro ou veja todos os produtos." : staff ? "Cadastre os produtos e eles aparecem aqui sozinhos." : "Volte em breve para conhecer as mercadorias."}</p>
            {filtered || page > 1 ? <ButtonLink href="/loja" variant="outline" className="mt-5">Ver todos os produtos</ButtonLink>
              : can(session, "products.write") && <ButtonLink href="/admin/produtos/novo" className="mt-5">Cadastrar produto</ButtonLink>}
          </Card>
        </>
      ) : (
        <section aria-label="Produtos" className="space-y-4">
          <Bar tags={tags} title={home ? "Todos os produtos" : undefined}
            text={`${total === 1 ? "1 produto" : `${total.toLocaleString("pt-BR")} produtos`}${category ? ` em ${category.name}` : ""}${q ? ` para “${q}”` : ""}`}>{filterSheet}</Bar>
          <ul key={`${q}-${slug}-${page}-${new URLSearchParams(active)}`} className="stagger-list grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-4">{products.map(card)}</ul>
        </section>
      )}
      {pages > 1 && (
        <nav aria-label="Páginas" className="flex items-center justify-center gap-3 text-sm text-neutral-600">
          {page > 1 && <ButtonLink href={href({ ...base, ...active, pagina: String(page - 1) })} variant="outline">Anterior</ButtonLink>}
          Página {page} de {pages}
          {page < pages && <ButtonLink href={href({ ...base, ...active, pagina: String(page + 1) })} variant="outline">Próxima</ButtonLink>}
        </nav>
      )}
    </div>
  );
}

/** Quantos produtos, o botão de filtros e o que está ligado (toque tira). */
function Bar({ title, text, tags, children }: { title?: string; text?: string; tags: { key: string; label: string; href: string }[]; children: React.ReactNode }) {
  return (
    <div>
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">{title && <h2 className="text-lg font-semibold text-navy-950">{title}</h2>}{text && <p role="status" className="break-words text-sm text-neutral-600">{text}</p>}</div>
        {children}
      </div>
      {tags.length > 0 && (
        <ul className="mt-3 flex flex-wrap gap-2">
          {tags.map((t) => <li key={t.key}><Link href={t.href} scroll={false} aria-label={`Tirar filtro: ${t.label}`} className="animate-pop flex min-h-10 items-center gap-1.5 rounded-full bg-accent-100 pl-3.5 pr-3 text-sm font-medium text-navy-950 transition active:scale-95">{t.label}<X aria-hidden className="h-4 w-4" /></Link></li>)}
        </ul>
      )}
    </div>
  );
}

type Chip = { key: string; label: string; count?: number; href: string; on: boolean };
/** Faixa que rola para o lado no celular, sem rolar a página. */
function Chips({ items, small }: { items: Chip[]; small?: boolean }) {
  return (
    <ul className="-mx-4 flex gap-2 overflow-x-auto px-4 py-1 [scrollbar-width:none] sm:-mx-8 sm:px-8 [&::-webkit-scrollbar]:hidden">
      {items.map((c) => (
        <li key={c.key} className="shrink-0">
          <Link href={c.href} scroll={false} aria-current={c.on ? "true" : undefined}
            className={cn("flex items-center gap-1.5 rounded-full font-medium transition duration-200 active:scale-95", small ? "min-h-10 px-4 text-[13px]" : "min-h-11 px-4 text-sm",
              c.on ? (small ? "bg-accent-500 text-navy-950" : "bg-navy-950 text-white") : "bg-white text-neutral-800 ring-1 ring-inset ring-neutral-200 hover:bg-neutral-100")}>
            {c.label}{c.count !== undefined && <span className={cn("text-xs tabular-nums", c.on ? (small ? "text-navy-950" : "text-accent-400") : "text-neutral-600")}>{c.count}</span>}
          </Link>
        </li>
      ))}
    </ul>
  );
}

function Closed({ logged }: { logged: boolean }) {
  return (
    <section className="hero pb-10 text-center">
      <HeroArt />
      <div className="stagger-list relative mx-auto max-w-md">
        <h1 className="text-3xl font-bold leading-tight">A loja abre em breve</h1>
        <p className="mt-2 text-sm leading-relaxed text-navy-100">Estamos preparando as mercadorias. {logged ? "Enquanto isso, acompanhe a sua conta." : "Cadastre a sua empresa e já fique com o acesso pronto."}</p>
        <div className="mt-6 flex justify-center gap-2.5">{logged ? <ButtonLink href="/conta">Minha conta</ButtonLink> : <><ButtonLink href="/cadastro">Cadastrar minha loja</ButtonLink><ButtonLink href="/entrar" variant="outlineInverted">Entrar</ButtonLink></>}</div>
      </div>
    </section>
  );
}
