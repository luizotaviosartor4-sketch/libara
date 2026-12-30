import { loadRules } from "@/lib/store-data";
import { ResaleNote } from "@/components/store/resale";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Alert, Card, HeroArt } from "@/components/ui";
import { can, requireStaff } from "@/lib/auth/session";
import { whatsappUrl } from "@/lib/crm/leads";
import { formatPercent, formatQty, grossMargin } from "@/lib/products";
import { discountOf, lineTotal, proposalMessage, validityText, type Situation } from "@/lib/proposals";
import { createClient } from "@/lib/supabase/server";
import { formatBRL, formatDateTime } from "@/lib/utils/format";
import { seesCost } from "../../produtos/access";
import { ProductPhoto } from "../../produtos/parts";
import { Path, ProposalRows, SituationBadge } from "../parts";
import { ProposalControls } from "./controls";
import { ProposalDocument } from "./document";

const UUID = /^[0-9a-f-]{36}$/i;
/** O navegador usa o título como nome do PDF. */
export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  if (!UUID.test(id)) return { title: "Proposta" };
  const { data } = await (await createClient()).from("v_proposals").select("number").eq("id", id).maybeSingle();
  return { title: data ? `Proposta ${data.number}` : "Proposta" };
}

export default async function ProposalPage({ params }: { params: Promise<{ id: string }> }) {
  const session = await requireStaff("sales.write");
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const supabase = await createClient();
  const [proposal, items, team, company] = await Promise.all([
    supabase.from("v_proposals").select("*").eq("id", id).maybeSingle(),
    supabase.from("proposal_items").select("id, product_id, quantity, unit_price, list_price").eq("proposal_id", id).order("position"),
    supabase.from("profiles").select("id, full_name, email").eq("kind", "staff"),
    supabase.from("settings").select("value").eq("key", "company").maybeSingle(),
  ]);
  const failed = [proposal, items, team, company].find((r) => r.error)?.error;
  if (failed) throw new Error(failed.message);
  const p = proposal.data;
  if (!p) notFound();
  const [rules, products, versions, orders] = await Promise.all([
    loadRules(items.data!.map((i) => i.product_id), p.customer_id),
    supabase.from("v_products").select("id, name, sku, unit, cover, available_quantity, cost").in("id", items.data!.map((i) => i.product_id)),
    p.opportunity_id ? supabase.from("v_proposals").select("id, number, situation, total, valid_until, closed_at, created_at").eq("opportunity_id", p.opportunity_id).neq("id", id).order("created_at", { ascending: false }).limit(20) : { data: [], error: null },
    supabase.from("orders").select("id, number").eq("proposal_id", id).neq("status", "cancelled").limit(1),
  ]);
  const missing = products.error ?? versions.error ?? orders.error;
  if (missing) throw new Error(missing.message);
  const order = orders.data![0] ?? null;

  const situation = p.situation as Situation;
  const open = situation === "draft" || situation === "pending" || situation === "sent" || situation === "expired";
  const person = new Map(team.data!.map((t) => [t.id, t.full_name || String(t.email)]));
  const who = (user: string | null) => person.get(user ?? "") ?? "Sistema";
  const product = new Map(products.data!.map((x) => [x.id, x]));
  const cost = seesCost(session);
  const rows = items.data!.map((i) => { const x = product.get(i.product_id); return { id: i.id, productId: i.product_id, name: x?.name ?? "Produto", sku: String(x?.sku ?? ""), unit: x?.unit ?? "un", cover: x?.cover ?? null, available: x?.available_quantity ?? 0, cost: x?.cost ?? null, quantity: i.quantity, price: i.unit_price, list: i.list_price, rule: rules.get(i.product_id)?.rule ?? null, blocked: rules.get(i.product_id)?.blocked ?? null }; });
  const margin = cost && rows.length > 0 && rows.every((r) => r.cost !== null) ? grossMargin(p.items_total, rows.reduce((n, r) => n + r.cost! * r.quantity, 0)) : null;
  const info = (company.data?.value ?? {}) as Record<string, string | undefined>;
  const party = p.party_name ?? "Cliente";
  const profile = p.customer_id && can(session, "customers.read") ? `/admin/clientes/${p.customer_id}` : p.lead_id ? `/admin/aquisicao/${p.lead_id}` : null;
  const message = proposalMessage({ number: p.number!, contact: p.contact_name, company: info.name || "LIBARA", items: rows, shipping: p.shipping_amount!, total: p.total!, payment: p.payment_terms, delivery: p.delivery_terms, conditions: p.conditions, validUntil: p.valid_until });
  const facts: [string, string | null][] = [
    ["Criada por", `${who(p.created_by)}, ${formatDateTime(p.created_at)}`],
    ["Desconto aprovado por", p.approval === "approved" ? `${who(p.approval_by)}, ${formatDateTime(p.approval_at)}` : null],
    ["Enviada em", p.sent_at && formatDateTime(p.sent_at)],
    [situation === "accepted" ? "Aceita em" : "Recusada em", p.closed_at && formatDateTime(p.closed_at)],
  ];
  const terms: [string, string | null][] = [["Pagamento", p.payment_terms], ["Entrega", p.delivery_terms], ["Observações", p.conditions]];

  return (
    <>
      <div className="space-y-5 print:hidden">
        <Link href="/admin/negociacoes" className="back-link">Voltar para as negociações</Link>
        <section className="hero">
          <HeroArt />
          <div className="stagger-list relative">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5"><p className="text-sm text-navy-100">Proposta {p.number}</p><SituationBadge value={situation} /></div>
            <h1 className="mt-1.5 break-words text-2xl font-bold leading-tight sm:text-3xl">{profile ? <Link href={profile} className="hover:underline">{party}</Link> : party}</h1>
            <p className="mt-4 text-4xl font-semibold tabular-nums tracking-tight">{formatBRL(p.total)}</p>
            {open && <p className="mt-1 text-sm text-navy-100">{validityText(p.valid_until)}</p>}
            <Path situation={situation} />
            <ProposalControls id={id} number={p.number!} party={party} situation={situation} needsApproval={p.needs_approval!} canWrite={can(session, "sales.write")} canApprove={can(session, "pricing.write")} whatsapp={whatsappUrl(p.phone)} message={message} order={order} isCustomer={Boolean(p.customer_id)} />
          </div>
        </section>

        {situation === "draft" && p.approval === "refused" && <Alert tone="warning" title="Desconto recusado">{who(p.approval_by)}: {p.approval_note}</Alert>}
        {situation === "pending" && <Alert tone="info" title="Aguardando aprovação do desconto">O maior desconto é de {formatPercent(p.max_discount!)}. {can(session, "pricing.write") ? "Confira os itens e decida." : "Você será avisado quando houver resposta."}</Alert>}
        {situation === "rejected" && p.closed_reason && <Alert tone="warning" title="Motivo da recusa">{p.closed_reason}</Alert>}
        {situation === "accepted" && <Alert tone="success" title={order ? `Virou o pedido ${order.number}` : "Proposta aceita"}>{order ? "O pagamento e a entrega continuam no pedido." : p.customer_id ? "Gere o pedido para reservar o estoque. Vira venda quando você confirmar." : <>Para gerar o pedido, este lead precisa virar cliente. {can(session, "sales.write") && can(session, "customers.write") && <Link href={`/admin/aquisicao/${p.lead_id}/converter`} className="font-medium underline">Transformar em cliente</Link>}</>}</Alert>}

        <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_20rem]">
          <Card className="min-w-0 p-5">
            <h2 className="font-semibold text-navy-950">{rows.length === 1 ? "1 produto" : `${rows.length} produtos`}</h2>
            <ul className="divide-y divide-neutral-100">
              {rows.map((r) => (
                <li key={r.id} className="animate-enter flex items-start gap-3 py-4 text-sm">
                  <ProductPhoto path={r.cover} alt="" className="w-14 shrink-0 rounded-xl" />
                  <div className="min-w-0 flex-1">
                    <Link href={`/admin/produtos/${r.productId}`} className="break-words font-medium text-navy-950 hover:underline">{r.name}</Link>
                    <p className="tabular-nums text-neutral-600">{formatQty(r.quantity, r.unit)} × {r.list > r.price && <s className="text-neutral-500">{formatBRL(r.list)}</s>} {formatBRL(r.price)}</p>
                    {r.list > r.price && <p className="text-xs font-medium text-accent-700">{formatPercent(discountOf(r.list, r.price))} de desconto</p>}
                    {r.rule && <ResaleNote rule={r.rule} className="mt-1.5 text-xs" />}
                    {r.blocked && !order && <p className="mt-1 text-xs font-medium text-red-700">{r.blocked}. O pedido não vai ser gerado com este produto.</p>}
                    {open && r.quantity > r.available && <p className="text-xs font-medium text-amber-800">{r.available > 0 ? `Só há ${formatQty(r.available, r.unit)} no estoque` : "Sem estoque agora"}</p>}
                  </div>
                  <p className="shrink-0 font-semibold tabular-nums text-navy-950">{formatBRL(lineTotal(r.price, r.quantity))}</p>
                </li>
              ))}
            </ul>
            <dl className="space-y-2 border-t border-neutral-100 pt-4 text-sm">
              {p.list_total! > p.items_total! && <Line label={`Desconto de ${formatPercent(p.discount!)}`}>−{formatBRL(p.list_total! - p.items_total!)}</Line>}
              {p.shipping_amount! > 0 && <Line label="Frete">{formatBRL(p.shipping_amount)}</Line>}
              {margin !== null && <Line label="Margem bruta"><span className={margin < 0 ? "text-red-700" : undefined}>{formatPercent(margin)}</span></Line>}
              <div className="flex items-end justify-between gap-3 pt-1"><dt className="text-neutral-600">Total</dt><dd className="text-xl font-semibold tabular-nums text-navy-950">{formatBRL(p.total)}</dd></div>
            </dl>
          </Card>
          <div className="space-y-5">
            <Card className="p-5">
              <h2 className="font-semibold text-navy-950">Condições</h2>
              <dl className="mt-3 space-y-3 text-sm">{terms.map(([label, value]) => <div key={label}><dt className="text-neutral-600">{label}</dt><dd className="whitespace-pre-line break-words text-neutral-900">{value ?? "Não informado"}</dd></div>)}</dl>
            </Card>
            <Card className="p-5">
              <h2 className="font-semibold text-navy-950">Andamento</h2>
              <dl className="mt-3 space-y-3 text-sm">{facts.filter(([, v]) => v).map(([label, value]) => <div key={label}><dt className="text-neutral-600">{label}</dt><dd className="break-words text-neutral-900">{value}</dd></div>)}</dl>
            </Card>
            {versions.data!.length > 0 && <Card className="p-5"><h2 className="font-semibold text-navy-950">Outras desta negociação</h2><ProposalRows rows={versions.data!} /></Card>}
          </div>
        </div>
      </div>
      <ProposalDocument company={info} p={{ number: p.number!, party, contact: p.contact_name, document: p.document, phone: p.phone, draft: p.status === "draft", date: p.sent_at ?? p.created_at!, validUntil: p.valid_until, items: rows,
        discount: p.discount!, listTotal: p.list_total!, itemsTotal: p.items_total!, shipping: p.shipping_amount!, total: p.total!, payment: p.payment_terms, delivery: p.delivery_terms, conditions: p.conditions }} />
    </>
  );
}

const Line = ({ label, children }: { label: string; children: React.ReactNode }) => <div className="flex justify-between gap-3"><dt className="text-neutral-600">{label}</dt><dd className="font-medium tabular-nums text-neutral-900">{children}</dd></div>;
