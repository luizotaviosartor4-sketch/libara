import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, CircleDollarSign, Hourglass, PackageX, TrendingDown, type LucideIcon } from "lucide-react";
import { ButtonLink, Card, FloatingSquares, RollingNumber } from "@/components/ui";
import { SearchBox } from "@/components/ui/search-box";
import { ShelfScene } from "@/components/ui/shelf-scene";
import { can, requireStaff } from "@/lib/auth/session";
import { searchTerm } from "@/lib/crm/leads";
import { formatQty } from "@/lib/products";
import { daysSince } from "@/lib/stock";
import { createClient } from "@/lib/supabase/server";
import { cn, formatBRL } from "@/lib/utils/format";
import { FilterSelect } from "../funil/filter-select";
import { categoryOptions, categoryTree, withDescendants } from "../produtos/options";
import { ProductPhoto } from "../produtos/parts";
import { IDLE_DAYS, Level, Situation } from "./parts";

export const metadata: Metadata = { title: "Estoque" };

const PAGE_SIZE = 24;
const PATH = "/admin/estoque";
const SHOW = [
  { id: "baixo", name: "Estoque baixo" }, { id: "zerado", name: "Sem estoque" }, { id: "reservado", name: "Com reserva" },
  { id: "parado-30", name: "Sem sair há 30 dias" }, { id: "parado-60", name: "Sem sair há 60 dias" }, { id: "parado-90", name: "Sem sair há 90 dias" },
];

type Summary = { products: number; value: number; without_cost: number; low: number; out: number; idle: number; reserved: number };

export default async function StockPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const session = await requireStaff("inventory.read");
  const sp = await searchParams;
  const one = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string).trim() : "");
  const q = one("q").slice(0, 80);
  const category = /^[0-9a-f-]{36}$/i.test(one("categoria")) ? one("categoria") : "";
  const show = SHOW.find((s) => s.id === one("mostrar"))?.id ?? "";
  const page = Math.max(1, Math.trunc(Number(one("pagina"))) || 1);
  const supabase = await createClient();
  const tree = await categoryTree(supabase, category);

  let list = supabase.from("v_stock").select("id, sku, name, unit, cover, active, min_stock, available_quantity, reserved_quantity, situation, idle_since", { count: "exact" });
  if (category) list = list.in("category_id", withDescendants(tree, category));
  if (show === "baixo") list = list.eq("situation", "low").eq("active", true);
  if (show === "zerado") list = list.eq("situation", "out").eq("active", true);
  if (show === "reservado") list = list.gt("reserved_quantity", 0);
  const idleDays = show.startsWith("parado-") ? Number(show.slice(7)) : 0;
  if (idleDays) list = list.lt("idle_since", new Date(Date.now() - idleDays * 86_400_000).toISOString());
  // Cada palavra pode estar em qualquer lugar do nome.
  for (const word of searchTerm(q).split("%").filter(Boolean).slice(0, 8)) list = list.like("search", `%${word}%`);
  const [{ data, count, error }, summary] = await Promise.all([
    (idleDays ? list.order("idle_since") : list.order("name")).order("id").range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1),
    supabase.rpc("stock_summary", { p_idle_days: IDLE_DAYS }),
  ]);
  // PGRST103: página além do fim (ex.: link antigo). Mostra vazio em vez de erro.
  if (error && error.code !== "PGRST103") throw new Error(error.message);
  if (summary.error) throw new Error(summary.error.message);

  const total = summary.data as Summary;
  const items = data ?? [];
  const filtered = Boolean(q || category || show);
  const pages = Math.max(1, Math.ceil((count ?? 0) / PAGE_SIZE));
  const filters = { ...(category && { categoria: category }), ...(show && { mostrar: show }) };
  const pageHref = (n: number) => `${PATH}?${new URLSearchParams({ ...filters, ...(q && { q }), pagina: String(n) })}`;
  const plural = (n: number, a: string, b: string) => `${n.toLocaleString("pt-BR")} ${n === 1 ? a : b}`;

  return (
    <div className="space-y-5">
      <section className="brand-surface relative overflow-hidden rounded-3xl p-6 text-white shadow-card sm:p-8">
        <FloatingSquares />
        <div className="stagger-list relative">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <h1 className="text-3xl font-bold leading-tight sm:text-4xl">Estoque</h1>
              <p className="mt-1.5 text-sm text-navy-100">{filtered ? plural(count ?? 0, "produto encontrado", "produtos encontrados") : total.products ? plural(total.products, "produto acompanhado", "produtos acompanhados") : "Entradas, saídas, reservas e avisos."}</p>
            </div>
            {total.products > 0 && <ButtonLink href={`${PATH}/movimentacoes`} variant="outlineInverted">Histórico</ButtonLink>}
          </div>
          {total.products > 0 && (
            <div className="mt-5 grid max-w-3xl grid-cols-2 gap-3 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)]">
              <div className="col-span-2 lg:col-span-1"><SearchBox path={PATH} params={filters} q={q} label="Buscar no estoque" placeholder="Nome ou código" /></div>
              <FilterSelect path={PATH} name="categoria" label="Categoria" all="Todas" value={category} options={categoryOptions(tree)} />
              <FilterSelect path={PATH} name="mostrar" label="Mostrar" all="Tudo" value={show} options={SHOW} />
            </div>
          )}
        </div>
      </section>

      {total.products > 0 && (
        <div className="stagger-list grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Tile icon={CircleDollarSign} label="Valor em estoque, pelo custo" note={total.without_cost ? `${total.without_cost} sem custo, fora da conta` : undefined}><span className="text-xl sm:text-2xl">{formatBRL(total.value)}</span></Tile>
          <Tile icon={TrendingDown} label="Estoque baixo" href={`${PATH}?mostrar=baixo`} on={show === "baixo"} alert={total.low > 0}><RollingNumber value={total.low} /></Tile>
          <Tile icon={PackageX} label="Sem estoque" href={`${PATH}?mostrar=zerado`} on={show === "zerado"} alert={total.out > 0}><RollingNumber value={total.out} /></Tile>
          <Tile icon={Hourglass} label={`Sem sair há ${IDLE_DAYS} dias`} href={`${PATH}?mostrar=parado-60`} on={show === "parado-60"} alert={total.idle > 0}><RollingNumber value={total.idle} /></Tile>
        </div>
      )}

      {!items.length ? (
        <Card key={`vazio-${filtered}`} className="overflow-hidden px-6 pb-9 pt-7 text-center">
          <ShelfScene className="mx-auto w-56" />
          <div className="stagger-list">
            <h2 className="mt-4 text-lg font-semibold text-navy-950">{filtered || page > 1 ? "Nenhum produto nesta situação" : "Cadastre um produto para controlar o estoque"}</h2>
            <p className="mx-auto mt-1.5 max-w-sm text-sm leading-relaxed text-neutral-600">{filtered || page > 1 ? "Mude a busca ou os filtros." : "Depois é só registrar a primeira entrada, com a quantidade e o custo."}</p>
            {filtered || page > 1 ? <ButtonLink href={PATH} variant="outline" className="mt-5">Ver tudo</ButtonLink>
              : can(session, "products.write") && <ButtonLink href="/admin/produtos/novo" className="mt-5">Cadastrar produto</ButtonLink>}
          </div>
        </Card>
      ) : (
        <ul key={`${q}-${category}-${show}-${page}`} className="stagger-list grid grid-cols-1 gap-3 lg:grid-cols-2">
          {items.map((s) => {
            const idle = s.idle_since ? daysSince(s.idle_since) : 0;
            return (
              <li key={s.id}>
                <Link href={`${PATH}/${s.id}`} className="group flex h-full items-center gap-4 rounded-2xl border border-neutral-200/80 bg-white p-3.5 shadow-card transition duration-300 hover:-translate-y-0.5 hover:shadow-lg active:scale-[0.98]">
                  <ProductPhoto path={s.cover} alt="" className="w-20 shrink-0 rounded-xl" />
                  <span className="min-w-0 flex-1">
                    <span className="flex items-start justify-between gap-2">
                      <h2 className="line-clamp-2 min-w-0 break-words text-sm font-semibold leading-snug text-navy-950">{s.name}</h2>
                      <ArrowRight aria-hidden className="mt-0.5 h-4 w-4 shrink-0 text-neutral-400 transition group-hover:translate-x-0.5" />
                    </span>
                    <span className="mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-1"><span className="font-semibold tabular-nums text-navy-950">{formatQty(s.available_quantity, s.unit!)}</span><Situation value={s.situation!} idle={idle} /></span>
                    <Level available={s.available_quantity!} min={s.min_stock!} className="mt-2.5" />
                    <span className="mt-2 block truncate text-xs text-neutral-600">
                      {[s.min_stock ? `avisa em ${formatQty(s.min_stock, s.unit!)}` : "", s.reserved_quantity ? `${formatQty(s.reserved_quantity, s.unit!)} em reserva` : "", idle >= 30 ? `sem sair há ${idle} dias` : "", s.active ? "" : "produto inativo"].filter(Boolean).join(" · ") || s.sku}
                    </span>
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

function Tile({ icon: Icon, label, note, href, on, alert, children }: { icon: LucideIcon; label: string; note?: string; href?: string; on?: boolean; alert?: boolean; children: React.ReactNode }) {
  const body = (
    <Card className={cn("flex h-full flex-col p-4", href && "group transition duration-200 hover:-translate-y-0.5 hover:shadow-lg active:scale-[0.97]", on && "ring-2 ring-accent-600")}>
      <span aria-hidden className={cn("grid h-9 w-9 place-items-center rounded-xl", alert ? "bg-accent-500 text-navy-950" : "bg-neutral-100 text-neutral-700")}><Icon className="h-[1.125rem] w-[1.125rem]" /></span>
      <span className="mt-3 text-3xl font-semibold tabular-nums tracking-tight text-navy-950">{children}</span>
      <span className="pt-0.5 text-sm text-neutral-600">{label}</span>
      {note && <span className="text-xs text-neutral-600">{note}</span>}
    </Card>
  );
  return href ? <Link href={href} className="block h-full rounded-[var(--radius-card)]">{body}</Link> : body;
}
