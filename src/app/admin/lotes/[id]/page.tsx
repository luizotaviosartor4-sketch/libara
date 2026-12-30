import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Calculator } from "lucide-react";
import { Alert, Badge, buttonClass, ButtonLink, Card, HeroArt } from "@/components/ui";
import { can, requireStaff } from "@/lib/auth/session";
import { canEditLot, CONDITIONS, dateOnly, describeChanges, EVIDENCE, FREIGHTS, LOT_STATUS, lotQty, movesFor, stockAge, storeFacts, type Condition, type Evidence, type Freight, type LotStatus } from "@/lib/lots";
import { createClient } from "@/lib/supabase/server";
import { formatBRL, formatDateTime } from "@/lib/utils/format";
import { byFit } from "@/lib/match/match";
import { todayBR } from "@/lib/proposals";
import { loadBuyers, loadInsights, rankBuyer, seesBuyers } from "../insights";
import { MatchItem, ScoreCard } from "../match-parts";
import { loadSimulations } from "../simulation-data";
import { Simulations } from "../simulations";
import { LotFiles, type LotFile } from "./files";
import { LotFlow } from "./flow";
import { MarketPrices } from "./prices";
import { StoreCard, type StoreProduct } from "./store-card";

export const metadata: Metadata = { title: "Lote" };

const NEXT: Record<LotStatus, string> = {
  draft: "Complete os dados e envie para análise.",
  review: "Alguém com permissão confere os dados e aprova ou devolve.",
  rejected: "Corrija o que foi pedido e envie de novo.",
  approved: "Publique para o comercial poder oferecer.",
  published: "Pronto para o comercial oferecer aos lojistas.",
  reserved: "Separado para uma loja. Marque como vendido quando fechar.",
  sold: "Venda concluída.",
  closed: "Fora de uso. O histórico continua guardado.",
};

export default async function LotPage({ params }: { params: Promise<{ id: string }> }) {
  const session = await requireStaff("lots.read");
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const writes = can(session, "lots.write");
  const supabase = await createClient();
  const [lot, events, files, simulations, inStore, store] = await Promise.all([
    supabase.from("v_lots").select("*").eq("id", id).maybeSingle(),
    supabase.from("lot_events").select("id, kind, status, note, changes, created_at, profiles(full_name, email)").eq("lot_id", id).order("id", { ascending: false }).limit(100),
    supabase.from("lot_files").select("id, kind, name, storage_path").eq("lot_id", id).order("created_at").order("id"),
    loadSimulations(supabase, session.userId, id),
    supabase.from("v_products").select("id, name, description, sku, base_price, suggested_retail_price, min_order_qty, active, available_quantity, reserved_quantity").eq("lot_id", id).maybeSingle(),
    supabase.from("settings").select("value").eq("key", "store_open").maybeSingle(),
  ]);
  const failed = lot.error ?? events.error ?? files.error ?? inStore.error;
  if (failed) throw new Error(failed.message);
  const l = lot.data;
  if (!l) notFound();
  const sp = inStore.data;
  const pictures = sp ? await supabase.from("product_images").select("id", { count: "exact", head: true }).eq("product_id", sp.id!) : null;
  if (pictures?.error) throw new Error(pictures.error.message);
  const [choice, bids] = sp ? await Promise.all([
    supabase.from("products").select("accepts_offers").eq("id", sp.id!).single(),
    can(session, "sales.write") ? supabase.from("lot_offers").select("id", { count: "exact", head: true }).eq("product_id", sp.id!).eq("status", "open") : null,
  ]) : [null, null];
  if (choice?.error ?? bids?.error) throw new Error((choice?.error ?? bids?.error)!.message);
  const product: StoreProduct | null = sp && {
    id: sp.id!, name: sp.name!, description: sp.description, sku: sp.sku!, price: sp.base_price!, retail: sp.suggested_retail_price, min: sp.min_order_qty!, active: sp.active!,
    available: sp.available_quantity!, reserved: sp.reserved_quantity!, photos: pictures!.count ?? 0, offers: choice!.data!.accepts_offers,
  };
  const paths = files.data!.map((f) => f.storage_path);
  const signed = paths.length ? (await supabase.storage.from("lots").createSignedUrls(paths, 3600)).data ?? [] : [];
  const url = new Map(signed.map((s) => [s.path, s.signedUrl]));

  const status = l.status as LotStatus, st = LOT_STATUS[status], ev = EVIDENCE[l.evidence as Evidence];
  const missing = l.missing!, blockers = l.blockers!;
  const permissions = (["lots.write", "lots.approve", "sales.write"] as const).filter((p) => can(session, p));
  // Tirar do ar e desfazer reserva são sempre possíveis; as outras mudanças exigem os dados em ordem.
  const stuck: LotStatus[] = [...(missing.length && status !== "published" ? ["review", "approved"] as const : []), ...(blockers.length && status !== "reserved" ? ["published", "reserved"] as const : [])];
  const moves = movesFor(status, permissions);
  const open = !["sold", "closed"].includes(status);
  const canSell = writes && can(session, "products.write") && (status === "approved" || status === "published") && !missing.length && !blockers.length;
  const age = stockAge(l.stock_since);
  const [insights, buyers] = await Promise.all([loadInsights(supabase, [l]), open && seesBuyers(session) ? loadBuyers(supabase) : null]);
  const insight = insights.get(id)!, nobody = new Map<string, string>();
  const fits = buyers?.rows.map((b) => rankBuyer(insight.offer, b, nobody)).filter((b) => !b.match.blocked.length).sort((a, b) => byFit(a.match, b.match));

  const Facts = ({ items }: { items: [string, React.ReactNode][] }) => (
    <dl className="mt-3 grid gap-x-6 gap-y-3 text-sm sm:grid-cols-2">
      {items.map(([label, value]) => <div key={label} className="min-w-0"><dt className="text-neutral-600">{label}</dt><dd className="whitespace-pre-line break-words text-neutral-900">{value || "Não informado"}</dd></div>)}
    </dl>
  );
  const optional = (items: [string, React.ReactNode][]) => items.filter(([, v]) => v);

  return (
    <div className="space-y-5">
      <Link href="/admin/lotes" className="back-link">Voltar para os lotes</Link>
      <section className="hero">
        <HeroArt />
        <div className="stagger-list relative">
          <p className="text-sm text-navy-200">{l.number}</p>
          <h1 className="mt-1 break-words text-2xl font-bold leading-tight sm:text-3xl">{l.title}</h1>
          <p className="mt-2 flex flex-wrap gap-1.5"><Badge tone={st.tone}>{st.label}</Badge><Badge tone={ev.tone}>{ev.label}</Badge></p>
          <div className="mt-5 flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="text-3xl font-semibold tabular-nums tracking-tight">{l.asking_price === null ? "Sem preço" : formatBRL(l.asking_price)}</p>
              <p className="mt-0.5 text-sm text-navy-100">{l.asking_price !== null && "por unidade · "}{lotQty(l.quantity, l.unit!)}{l.total_value ? ` · ${formatBRL(l.total_value)} no total` : ""}</p>
            </div>
            <ButtonLink href={`/admin/lotes/calculadora?lote=${id}`} variant="outlineInverted"><Calculator aria-hidden className="h-4 w-4" /> Simular revenda</ButtonLink>
          </div>
        </div>
      </section>

      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="space-y-5 lg:order-2">
          <Card className="p-5">
            <h2 className="font-semibold text-navy-950">Próximo passo</h2>
            <p className="mt-1 text-sm text-neutral-600">{NEXT[status]}</p>
            {l.status_note && <p className="mt-3 whitespace-pre-line break-words rounded-xl bg-neutral-50 p-3 text-sm text-neutral-900">{l.status_note}</p>}
            {open && missing.length > 0 && <div className="mt-3"><Alert tone="warning" title="Falta preencher">{missing.join(", ").replace(/^./, (c) => c.toUpperCase())}.</Alert></div>}
            {!["draft", "sold", "closed"].includes(status) && blockers.length > 0 && <div className="mt-3"><Alert tone="warning" title={status === "published" || status === "reserved" ? "Precisa de atenção" : "Ainda não pode ser publicado"}>{blockers.join(". ")}.</Alert></div>}
            {writes && canEditLot(status) && missing.length > 0 && <ButtonLink href={`/admin/lotes/${id}/editar`} className="mt-4 w-full">Completar dados</ButtonLink>}
            <LotFlow id={id} title={l.title!} status={status} moves={moves} canDelete={status === "draft" && writes} stuck={stuck} />
            {writes && canEditLot(status) && !missing.length && <Link href={`/admin/lotes/${id}/editar`} className={buttonClass("outline", "sm", "mt-3")}>Editar lote</Link>}
          </Card>
          {(canSell || product) && <StoreCard lot={{ id, title: l.title!, description: l.description, cost: l.asking_price ?? 0, min: l.min_order_qty, unit: l.unit!, quantity: l.quantity ?? 0 }} product={product}
            photos={files.data!.flatMap((f) => (f.kind === "photo" && url.get(f.storage_path) ? [{ id: f.id, url: url.get(f.storage_path)! }] : []))}
            facts={[...storeFacts(l), ...(l.resale_rule ? [["Revenda", l.resale_rule] as [string, string]] : [])]} live={Boolean(product?.active) && status === "published" && !blockers.length} canSell={canSell} storeOpen={store.data?.value === true} waiting={bids && (bids.count ?? 0)} />}
          {open && <ScoreCard score={insight.score} />}
        </div>
        <div className="min-w-0 space-y-5">
          <Card className="p-5">
            <h2 className="font-semibold text-navy-950">Mercadoria</h2>
            {l.description && <p className="mt-2 whitespace-pre-line break-words text-sm leading-relaxed text-neutral-800">{l.description}</p>}
            <Facts items={[
              ...(can(session, "suppliers.read") ? [["Fornecedor", <Link key="s" href={`/admin/fornecedores/${l.supplier_id}`} className="font-medium text-accent-700 hover:underline">{l.supplier_name}</Link>] as [string, React.ReactNode]] : []),
              ["Categoria", l.category_name], ["Condição", l.condition && CONDITIONS[l.condition as Condition]],
              ...optional([["Marca", l.brand], ["Código do fornecedor", l.sku], ["Código de barras", l.gtin], ["Número do lote", l.batch_code]]),
            ]} />
          </Card>
          <LotFiles lotId={id} canWrite={writes} files={files.data!.map((f): LotFile => ({ id: f.id, kind: f.kind as LotFile["kind"], name: f.name, url: url.get(f.storage_path) ?? null }))} />
          <Card className="p-5">
            <h2 className="font-semibold text-navy-950">Negócio</h2>
            <Facts items={[
              ["Menor preço aceito", l.min_price === null ? null : `${formatBRL(l.min_price)} por unidade`],
              ["Pedido mínimo", l.min_order_qty === null ? null : lotQty(l.min_order_qty, l.unit!)],
              ["Pagamento", l.payment_terms],
              ["Frete", [l.freight && FREIGHTS[l.freight as Freight], l.freight_notes].filter(Boolean).join("\n")],
              ["Onde está", [l.city, l.state].filter(Boolean).join(" / ")],
              ["Disponível até", l.available_until && dateOnly(l.available_until)],
              ["Parado há", age],
              ...optional([["Fabricação", l.manufactured_on && dateOnly(l.manufactured_on)], ["Validade", l.expires_on && dateOnly(l.expires_on)], ["Certificação", l.certification], ["Garantia", l.warranty], ["Regra de revenda", l.resale_rule], ["Outras restrições", l.restrictions], ["Impedimento legal", l.legal_issue], ["Observações da equipe", l.notes]]),
            ]} />
            <p className="mt-4 border-t border-neutral-100 pt-3 text-xs leading-relaxed text-neutral-600">Dados informados pelo fornecedor. Comprovação: {ev.label.toLowerCase()}. {ev.hint}</p>
          </Card>
          <MarketPrices lotId={id} condition={l.condition as Condition | null} asking={l.asking_price} prices={insight.prices} refs={{ consumer: insight.consumer, reseller: insight.reseller }} today={todayBR()} me={session.userId} canRemoveAll={writes} canAdd={open} />
          {fits && (
            <Card className="p-5">
              <h2 className="font-semibold text-navy-950">Lojas que combinam</h2>
              {fits.length ? <ul className="divide-y divide-neutral-100">{fits.slice(0, 3).map((b) => <MatchItem key={b.id} title={b.name} note={b.place || "Cidade não informada"} href={b.href} link="Abrir a ficha da loja" match={b.match} />)}</ul>
                : <p className="mt-1 text-sm text-neutral-600">{buyers!.rows.length ? "Nenhuma das lojas com perfil serve para este lote hoje." : "Preencha “O que a loja procura” na ficha dos leads e clientes para ver as combinações."}</p>}
              {buyers!.rows.length > 0 && <Link href={`/admin/lotes/${id}/lojas`} className={buttonClass("outline", "sm", "mt-3")}>{fits.length > 3 ? `Ver as ${fits.length} lojas` : "Ver detalhes"}</Link>}
            </Card>
          )}
          <Simulations items={simulations} empty="Nenhuma ainda. Use “Simular revenda” para ver custos, margem e retorno." />
          <Card className="p-5">
            <h2 className="font-semibold text-navy-950">Histórico</h2>
            <ol className="mt-3 space-y-4 text-sm">
              {events.data!.map((e) => (
                <li key={e.id} className="border-l-2 border-neutral-200 pl-4">
                  <p className="font-medium text-navy-950">{e.kind === "created" ? "Lote cadastrado" : e.kind === "store" ? "Colocado na loja" : e.kind === "edited" ? "Dados alterados" : LOT_STATUS[e.status as LotStatus].label}</p>
                  {e.note && <p className="whitespace-pre-line break-words text-neutral-800">{e.note}</p>}
                  {e.kind === "edited" && <ul className="text-neutral-800">{describeChanges(e.changes as Record<string, [unknown, unknown]>).map((t) => <li key={t} className="break-words">{t}</li>)}</ul>}
                  <p className="text-xs text-neutral-600">{e.profiles?.full_name || String(e.profiles?.email ?? "Sistema")} · {formatDateTime(e.created_at)}</p>
                </li>
              ))}
            </ol>
          </Card>
        </div>
      </div>
    </div>
  );
}
