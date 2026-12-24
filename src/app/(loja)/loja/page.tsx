import type { Metadata } from "next";
import Link from "next/link";
import { Alert, ButtonLink, Card, HeroArt } from "@/components/ui";
import { SearchBox } from "@/components/ui/search-box";
import { ShelfScene } from "@/components/ui/shelf-scene";
import { CARD_COLUMNS, ProductCard } from "@/components/store/product-card";
import { can, getSession } from "@/lib/auth/session";
import { searchTerm } from "@/lib/crm/leads";
import { categoryNodes, type StoreCategory } from "@/lib/store";
import { isBuyer, loadCart, loadPrices, priceNote, storeIsOpen } from "@/lib/store-data";
import { createClient } from "@/lib/supabase/server";
import { cn } from "@/lib/utils/format";

export const metadata: Metadata = { title: "Loja", description: "Mercadorias para lojistas e revendedores de diferentes segmentos." };

const PAGE_SIZE = 24;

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

  let list = supabase.from("v_catalog").select(CARD_COLUMNS, { count: "exact" });
  if (category) list = list.in("category_id", category.ids);
  for (const word of searchTerm(q).split("%").filter(Boolean).slice(0, 8)) list = list.like("search_text", `%${word}%`);
  // "in_stock", "low_stock", "out_of_stock": em ordem, o que acabou fica no fim.
  const { data, count, error } = await list.order("availability").order("name").order("id").range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1);
  if (error && error.code !== "PGRST103") throw new Error(error.message);
  const products = data ?? [];
  const prices = await loadPrices(session, products);
  const note = priceNote(session);
  const inCart = new Map(cart?.items.map((i) => [i.id, i.quantity]));

  const filtered = Boolean(q || category);
  const pages = Math.max(1, Math.ceil((count ?? 0) / PAGE_SIZE));
  const filters: Record<string, string> = category ? { categoria: category.slug } : {};
  const href = (extra: Record<string, string>) => `/loja?${new URLSearchParams({ ...(q && { q }), ...extra })}`;
  const first = session?.profile.full_name.split(" ")[0];

  return (
    <div className="space-y-5">
      <section className="hero">
        <HeroArt />
        <div className="stagger-list relative">
          <h1 className="pr-10 text-3xl font-bold leading-tight sm:text-4xl">{buyer && first ? `Olá, ${first}` : "Loja LIBARA"}</h1>
          <p className="mt-1.5 max-w-md text-sm text-navy-100">{buyer ? "Escolha os produtos. Os preços já são os da sua empresa." : "Mercadorias de diferentes segmentos para a sua loja revender."}</p>
          <div className="mt-5 max-w-xl"><SearchBox path="/loja" params={filters} q={q} label="Buscar na loja" placeholder="O que a sua loja precisa?" /></div>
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
      {session && !staff && !buyer && <Alert tone="info" title={session.customer?.status === "pending" ? "Seu cadastro está em análise" : "Sua conta não pode comprar agora"}>{session.customer?.status === "pending" ? "Você já pode conhecer os produtos. Preços e pedidos são liberados com a aprovação." : <>Veja o motivo em <Link href="/conta" className="font-medium underline">Conta</Link>.</>}</Alert>}

      {tree.length > 0 && (
        <nav aria-label="Categorias" className="space-y-2">
          <Chips items={[{ key: "todas", label: "Tudo", href: href({}), on: !category }, ...tree.map((c) => ({ key: c.id, label: c.name, count: c.total, href: href({ categoria: c.slug }), on: root?.id === c.id }))]} />
          {root && root.children.length > 0 && <Chips small items={root.children.map((c) => ({ key: c.id, label: c.name, count: c.total, href: href({ categoria: category?.id === c.id ? root.slug : c.slug }), on: category?.id === c.id }))} />}
        </nav>
      )}

      {!products.length ? (
        <Card className="overflow-hidden px-6 pb-9 pt-7 text-center">
          <ShelfScene className="mx-auto w-56" />
          <h2 className="mt-4 text-lg font-semibold text-navy-950">{filtered || page > 1 ? "Nenhum produto encontrado" : "As prateleiras estão sendo montadas"}</h2>
          <p className="mx-auto mt-1.5 max-w-sm text-sm leading-relaxed text-neutral-600">{filtered || page > 1 ? "Tente outra palavra ou veja todos os produtos." : staff ? "Cadastre os produtos e eles aparecem aqui sozinhos." : "Volte em breve para conhecer as mercadorias."}</p>
          {filtered || page > 1 ? <ButtonLink href="/loja" variant="outline" className="mt-5">Ver todos os produtos</ButtonLink>
            : can(session, "products.write") && <ButtonLink href="/admin/produtos/novo" className="mt-5">Cadastrar produto</ButtonLink>}
        </Card>
      ) : (
        <>
          {filtered && <p role="status" className="text-sm text-neutral-600">{count === 1 ? "1 produto" : `${(count ?? 0).toLocaleString("pt-BR")} produtos`}{category ? ` em ${category.name}` : ""}{q ? ` para “${q}”` : ""}</p>}
          <ul key={`${q}-${slug}-${page}`} className="stagger-list grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-4">
            {products.map((p) => <ProductCard key={p.id} p={p} price={prices.get(p.id!)} note={note} quantity={buyer ? inCart.get(p.id!) ?? 0 : undefined} />)}
          </ul>
        </>
      )}
      {pages > 1 && (
        <nav aria-label="Páginas" className="flex items-center justify-center gap-3 text-sm text-neutral-600">
          {page > 1 && <ButtonLink href={href({ ...filters, pagina: String(page - 1) })} variant="outline" size="sm">Anterior</ButtonLink>}
          Página {page} de {pages}
          {page < pages && <ButtonLink href={href({ ...filters, pagina: String(page + 1) })} variant="outline" size="sm">Próxima</ButtonLink>}
        </nav>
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
            className={cn("flex items-center gap-1.5 rounded-full font-medium transition duration-200 active:scale-95", small ? "px-3.5 py-1.5 text-xs" : "px-4 py-2.5 text-sm",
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
