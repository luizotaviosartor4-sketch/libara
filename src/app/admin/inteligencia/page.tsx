import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowRight, Crown, TrendingDown, UserRoundX } from "lucide-react";
import { BarList } from "@/components/charts/bar-list";
import { ButtonLink, Card, RollingNumber, StoreScene } from "@/components/ui";
import { can, requireStaff } from "@/lib/auth/session";
import { daysText, readWindow, rhythmText, WINDOWS, type CustomersIntel } from "@/lib/intel";
import { shortBRL } from "@/lib/orders";
import { createClient } from "@/lib/supabase/server";
import { formatBRL } from "@/lib/utils/format";
import { leadOptions } from "../aquisicao/options";
import { Avatar, ContactShortcuts } from "../clientes/parts";
import { FilterSelect } from "../funil/filter-select";
import { Panel } from "../performance";
import { Compare, Hero, intelTabs, Nothing, PAGE_SIZE, Pages, Pick, type Search } from "./parts";

export const metadata: Metadata = { title: "Inteligência comercial" };
const PATH = "/admin/inteligencia";
const LISTS = { caindo: "falling", parados: "stopped", maiores: "top" } as const;
type List = keyof typeof LISTS;

export default async function CustomersIntelPage({ searchParams }: { searchParams: Search }) {
  const session = await requireStaff("reports.view");
  const tabs = intelTabs(session);
  if (!tabs.length) redirect("/admin/sem-permissao");
  if (tabs[0]!.id !== "clientes") redirect(tabs[0]!.href);
  const sp = await searchParams;
  const one = (k: string) => (typeof sp[k] === "string" ? sp[k] : "");
  const days = readWindow(one("dias"));
  const owner = /^[0-9a-f-]{36}$/i.test(one("vendedor")) ? one("vendedor") : "";
  const page = Math.max(1, Math.min(500, Math.trunc(Number(one("pagina"))) || 1));
  const asked = (Object.keys(LISTS) as List[]).find((l) => l === one("lista"));
  const supabase = await createClient();
  const load = async (list: List) => {
    const { data, error } = await supabase.rpc("intel_customers", { p_show: LISTS[list], p_days: days, ...(owner && { p_owner: owner }), p_limit: PAGE_SIZE, p_offset: list === "maiores" ? 0 : (page - 1) * PAGE_SIZE });
    if (error) throw new Error(error.message);
    return data as unknown as CustomersIntel;
  };
  const [first, options] = await Promise.all([load(asked ?? "caindo"), leadOptions({ owner, segment: "" })]);
  // Sem escolha, abre na primeira lista que tem alguém.
  const list: List = asked ?? (first.falling ? "caindo" : first.stopped ? "parados" : "maiores");
  const d = list === (asked ?? "caindo") ? first : await load(list);
  const keep = { ...(days !== 60 && { dias: String(days) }), ...(owner && { vendedor: owner }) };
  const href = (l: List, n = 1) => `${PATH}?${new URLSearchParams({ ...keep, lista: l, ...(n > 1 && { pagina: String(n) }) })}`;
  const whole = { caindo: d.falling, parados: d.stopped, maiores: d.buyers }[list];

  return (
    <div className="space-y-5">
      <Hero session={session} active="clientes" text="Quem precisa de atenção agora, pelas vendas confirmadas.">
        <div className="mt-4 grid max-w-md grid-cols-2 gap-3">
          <FilterSelect path={PATH} name="dias" label="Comparar últimos" value={String(days)} options={WINDOWS} />
          <FilterSelect path={PATH} name="vendedor" label="Vendedor" all="Todos" value={owner} options={options.team} />
        </div>
      </Hero>
      {!d.buyers && !d.stopped ? (
        <Nothing scene={<StoreScene className="mx-auto w-52" />} title={owner ? "Nenhum cliente com compra para este vendedor" : "Ainda não há vendas para analisar"} text={owner ? "Escolha outro vendedor ou veja todos." : "Confirme o primeiro pedido e os clientes aparecem aqui, com o ritmo de compra de cada um."}>
          {owner ? <ButtonLink href={PATH} variant="outline" className="mt-5">Ver todos</ButtonLink> : <ButtonLink href="/admin/pedidos" className="mt-5">Ver pedidos</ButtonLink>}
        </Nothing>
      ) : (
        <>
          <div className="lift stagger-list grid grid-cols-2 gap-3 sm:grid-cols-3">
            <Pick icon={TrendingDown} label="Comprando menos" note={d.lost > 0 ? `${shortBRL(d.lost)} a menos` : undefined} href={href("caindo")} on={list === "caindo"} alert={d.falling > 0}><RollingNumber value={d.falling} /></Pick>
            <Pick icon={UserRoundX} label="Pararam de comprar" note={`${d.inactive} dias ou mais`} href={href("parados")} on={list === "parados"} alert={d.stopped > 0}><RollingNumber value={d.stopped} /></Pick>
            <div className="col-span-2 sm:col-span-1"><Pick wide icon={Crown} label="Compraram em 12 meses" note={`${shortBRL(d.year)} no total`} href={href("maiores")} on={list === "maiores"}><RollingNumber value={d.buyers} /></Pick></div>
          </div>
          <div key={`${list}-${days}-${owner}-${page}`} className="animate-enter space-y-4">
            {!d.rows.length ? (
              <Nothing scene={<StoreScene className="mx-auto w-52" />} title={page > 1 ? "Não há mais clientes nesta lista" : list === "caindo" ? "Ninguém comprando menos" : "Ninguém parado"}
                text={page > 1 ? "Volte para o começo da lista." : list === "caindo" ? `Todos mantiveram as compras na comparação com os ${days} dias anteriores.` : `Nenhum cliente está há ${d.inactive} dias ou mais sem comprar.`}>
                {page > 1 && <ButtonLink href={href(list)} variant="outline" className="mt-5">Voltar ao começo</ButtonLink>}
              </Nothing>
            ) : list === "maiores" ? (
              <Panel title="Maiores clientes" note={d.buyers > PAGE_SIZE ? `Os ${PAGE_SIZE} que mais compraram nos últimos 12 meses` : "Compras confirmadas nos últimos 12 meses"}>
                <BarList empty="" total={d.year} bars={d.rows.map((c) => ({ key: c.id, name: c.name, value: c.year, text: formatBRL(c.year), href: `/admin/clientes/${c.id}`,
                  note: `${c.sales} ${c.sales === 1 ? "compra" : "compras"}, a última ${c.days ? `há ${daysText(c.days)}` : "hoje"}` }))} />
              </Panel>
            ) : (
              <>
                <p className="px-1 text-sm text-neutral-600">{list === "caindo" ? `Caíram 30% ou mais em relação aos ${days} dias anteriores, ou passaram do ritmo de sempre. A maior queda vem primeiro.` : "Os que mais compraram nos últimos 12 meses vêm primeiro."}</p>
                <ul className="stagger-list grid grid-cols-1 gap-3 lg:grid-cols-2">
                  {d.rows.map((c) => (
                    <li key={c.id}>
                      <Card className="flex h-full flex-col p-4 sm:p-5">
                        <div className="flex items-start gap-3">
                          <Avatar name={c.name} />
                          <div className="min-w-0 flex-1">
                            <h2 className="break-words font-semibold leading-snug text-navy-950"><Link href={`/admin/clientes/${c.id}`} className="hover:underline">{c.name}</Link></h2>
                            <p className="text-sm text-neutral-600">{c.seller ?? "Sem vendedor"}</p>
                          </div>
                          {list === "parados" && <p className="shrink-0 text-right text-xs text-neutral-600"><span className="block text-2xl font-semibold leading-none tabular-nums text-navy-950">{c.days}</span>dias</p>}
                          {list === "caindo" && c.fewer && <p className="shrink-0 rounded-lg bg-amber-50 px-2 py-1 text-sm font-semibold tabular-nums text-amber-800">{Math.round(((c.now - c.before) / c.before) * 100).toLocaleString("pt-BR")}%</p>}
                        </div>
                        {list === "caindo" && c.fewer && <Compare before={c.before} now={c.now} format={formatBRL} unit={d.window} />}
                        <p className="mt-3 text-sm leading-relaxed text-neutral-700">
                          {list === "parados" && `Comprou ${formatBRL(c.year)} em 12 meses, em ${c.sales} ${c.sales === 1 ? "compra" : "compras"}. `}
                          {rhythmText(c)}
                        </p>
                        <div className="mt-auto flex items-center gap-2 pt-4">
                          <ContactShortcuts contact={{ entity: "customer", id: c.id }} name={c.name} phone={c.phone} email={null} />
                          <Link href={`/admin/clientes/${c.id}`} className="group ml-auto inline-flex h-10 items-center gap-1.5 text-sm font-medium text-navy-950 hover:underline">Ver cliente<ArrowRight aria-hidden className="h-4 w-4 transition group-hover:translate-x-0.5" /></Link>
                        </div>
                      </Card>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </div>
          {list !== "maiores" && <Pages page={page} total={whole} href={(n) => href(list, n)} />}
          {can(session, "settings.write") && list === "parados" && <p className="px-1 text-xs text-neutral-600">O prazo de {d.inactive} dias muda em <Link href="/admin/configuracoes/lembretes" className="font-medium underline">Configurações, Lembretes</Link>.</p>}
        </>
      )}
    </div>
  );
}
