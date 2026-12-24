import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Hourglass, PackageX, Trophy } from "lucide-react";
import { BarList } from "@/components/charts/bar-list";
import { ButtonLink, Card, RollingNumber } from "@/components/ui";
import { ShelfScene } from "@/components/ui/shelf-scene";
import { can, requireStaff } from "@/lib/auth/session";
import { change } from "@/lib/crm/dashboard";
import { coverText, daysText, readWindow, WINDOWS, type ProductsIntel } from "@/lib/intel";
import { shortBRL } from "@/lib/orders";
import { formatQty } from "@/lib/products";
import { createClient } from "@/lib/supabase/server";
import { cn, formatBRL } from "@/lib/utils/format";
import { FilterSelect } from "../../funil/filter-select";
import { Panel } from "../../performance";
import { ProductPhoto } from "../../produtos/parts";
import { Hero, intelTabs, Nothing, PAGE_SIZE, Pages, Pick, type Search } from "../parts";

export const metadata: Metadata = { title: "Produtos · Inteligência comercial" };
const PATH = "/admin/inteligencia/produtos";
const LISTS = { acabando: "ending", parados: "idle", vendidos: "top" } as const;
type List = keyof typeof LISTS;

export default async function ProductsIntelPage({ searchParams }: { searchParams: Search }) {
  const session = await requireStaff("reports.view");
  if (!intelTabs(session).length) redirect("/admin/sem-permissao");
  const sp = await searchParams;
  const one = (k: string) => (typeof sp[k] === "string" ? sp[k] : "");
  const days = readWindow(one("dias"));
  const page = Math.max(1, Math.min(500, Math.trunc(Number(one("pagina"))) || 1));
  const stock = can(session, "inventory.read");
  const asked = stock ? (Object.keys(LISTS) as List[]).find((l) => l === one("lista")) : "vendidos";
  const supabase = await createClient();
  const load = async (list: List) => {
    const { data, error } = await supabase.rpc("intel_products", { p_show: LISTS[list], p_days: days, p_limit: PAGE_SIZE, p_offset: list === "vendidos" ? 0 : (page - 1) * PAGE_SIZE });
    if (error) throw new Error(error.message);
    return data as unknown as ProductsIntel;
  };
  const first = await load(asked ?? "acabando");
  const list: List = asked ?? (first.ending ? "acabando" : first.sold ? "vendidos" : first.idle ? "parados" : "acabando");
  const d = list === (asked ?? "acabando") ? first : await load(list);
  const href = (l: List, n = 1) => `${PATH}?${new URLSearchParams({ ...(days !== 60 && { dias: String(days) }), lista: l, ...(n > 1 && { pagina: String(n) }) })}`;
  const link = (id: string) => (stock && list !== "vendidos" ? `/admin/estoque/${id}` : can(session, "products.read") ? `/admin/produtos/${id}` : undefined);

  return (
    <div className="space-y-5">
      <Hero session={session} active="produtos" text={stock ? "O que comprar antes de faltar e o que está parado na prateleira." : "O que mais sai, pelas vendas confirmadas."}>
        <div className="mt-4 max-w-[13rem]"><FilterSelect path={PATH} name="dias" label="Vendas dos últimos" value={String(days)} options={WINDOWS} /></div>
      </Hero>
      {stock && (
        <div className="lift stagger-list grid grid-cols-2 gap-3 sm:grid-cols-3">
          <Pick icon={PackageX} label="Acabando" note="no ritmo atual" href={href("acabando")} on={list === "acabando"} alert={d.ending > 0}><RollingNumber value={d.ending} /></Pick>
          <Pick icon={Hourglass} label={`Parados há ${days} dias`} note={d.idle_value ? `${shortBRL(d.idle_value)} em custo` : undefined} href={href("parados")} on={list === "parados"} alert={d.idle > 0}><RollingNumber value={d.idle} /></Pick>
          <div className="col-span-2 sm:col-span-1"><Pick wide icon={Trophy} label="Com venda no período" note={`${shortBRL(d.value)} em mercadoria`} href={href("vendidos")} on={list === "vendidos"}><RollingNumber value={d.sold} /></Pick></div>
        </div>
      )}
      <div key={`${list}-${days}-${page}`} className="animate-enter space-y-4">
        {!d.rows.length ? (
          <Nothing scene={<ShelfScene className="mx-auto w-56" />} title={page > 1 ? "Não há mais produtos nesta lista" : { acabando: "Nada acabando", parados: "Nada parado", vendidos: "Nenhuma venda no período" }[list]}
            text={page > 1 ? "Volte para o começo da lista." : { acabando: "Quando um produto que vende estiver perto de faltar, ele aparece aqui com a quantidade sugerida para compra.", parados: `Nenhum produto com estoque está há ${days} dias sem sair.`, vendidos: "Os produtos aparecem aqui assim que um pedido for confirmado." }[list]}>
            {page > 1 && <ButtonLink href={href(list)} variant="outline" className="mt-5">Voltar ao começo</ButtonLink>}
          </Nothing>
        ) : list === "vendidos" ? (
          <Panel title="Mais vendidos" note={`${d.sold > PAGE_SIZE ? `Os ${PAGE_SIZE} maiores, em valor` : "Em valor"}, com a mudança sobre os ${days} dias anteriores`}>
            <BarList empty="" total={d.value} bars={d.rows.map((p) => {
              const c = change({ now: p.value!, before: p.value_before! }, shortBRL);
              return { key: p.id, name: p.name, value: p.value!, text: formatBRL(p.value!), href: link(p.id), note: `${formatQty(p.qty, p.unit)} · ${p.value_before ? (c.tone === "same" ? "igual a antes" : `${c.text} sobre antes`) : "sem venda antes"}` };
            })} />
          </Panel>
        ) : (
          <>
            <p className="px-1 text-sm text-neutral-600">{list === "acabando" ? "A sugestão de compra cobre 30 dias de venda, mais o prazo do fornecedor quando ele está cadastrado. É uma conta pelo ritmo recente: confira antes de comprar." : "O que tem mais dinheiro parado vem primeiro."}</p>
            <ul className="stagger-list grid grid-cols-1 gap-3 lg:grid-cols-2">
              {d.rows.map((p) => (
                <li key={p.id}>
                  <Link href={link(p.id)!} className="group flex h-full items-start gap-4 rounded-2xl border border-neutral-200/80 bg-white p-3.5 shadow-card transition duration-300 hover:-translate-y-0.5 hover:shadow-lg active:scale-[0.98]">
                    <ProductPhoto path={p.cover} alt="" className="w-20 shrink-0 rounded-xl" />
                    <span className="min-w-0 flex-1 text-sm">
                      <h2 className="line-clamp-2 break-words font-semibold leading-snug text-navy-950">{p.name}</h2>
                      {list === "acabando" ? (
                        <>
                          <span className={cn("mt-1.5 inline-block rounded-lg px-2 py-0.5 text-xs font-semibold", (p.available ?? 0) <= 0 ? "bg-red-50 text-red-700" : "bg-amber-50 text-amber-800")}>{coverText(p)}</span>
                          <span className="mt-1.5 block text-neutral-700">{p.available! > 0 ? `${formatQty(p.available, p.unit)} disponíveis. ` : ""}Vendeu {formatQty(p.qty, p.unit)} em {days} dias.</span>
                          {p.buy! > 0 && <span className="mt-1.5 block font-medium text-navy-950">Comprar cerca de {formatQty(p.buy, p.unit)}{p.lead ? <span className="font-normal text-neutral-600"> · entrega em {daysText(p.lead)}</span> : null}</span>}
                        </>
                      ) : (
                        <>
                          <span className="mt-1.5 block text-neutral-700">Sem sair há {daysText(p.idle!)}. {formatQty(p.stock, p.unit)} em estoque.</span>
                          {p.cost_value !== null && <span className="mt-1 block font-medium tabular-nums text-navy-950">{formatBRL(p.cost_value)} em custo</span>}
                        </>
                      )}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
      {list !== "vendidos" && <Pages page={page} total={list === "acabando" ? d.ending : d.idle} href={(n) => href(list, n)} />}
    </div>
  );
}
