import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Alert } from "@/components/ui";
import { PageHeader } from "@/components/ui/page-header";
import { can, requireStaff } from "@/lib/auth/session";
import { moneyText } from "@/lib/proposals";
import { createClient } from "@/lib/supabase/server";
import { seesCost } from "../../../produtos/access";
import { ProposalEditor, type Line } from "../../editor";
import { proposalSettings } from "../../settings";

export const metadata: Metadata = { title: "Editar proposta" };

export default async function EditProposalPage({ params }: { params: Promise<{ id: string }> }) {
  const session = await requireStaff("crm.write");
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const supabase = await createClient();
  const [proposal, items, settings] = await Promise.all([
    supabase.from("v_proposals").select("*").eq("id", id).maybeSingle(),
    supabase.from("proposal_items").select("product_id, quantity, unit_price, list_price").eq("proposal_id", id).order("position"),
    proposalSettings(supabase),
  ]);
  if (proposal.error ?? items.error) throw new Error((proposal.error ?? items.error)!.message);
  const p = proposal.data;
  if (!p) notFound();
  if (p.status !== "draft") redirect(`/admin/negociacoes/${id}`);
  const products = items.data!.length ? await supabase.from("v_products").select("id, name, sku, unit, cover, available_quantity, min_order_qty, cost, active").in("id", items.data!.map((i) => i.product_id)) : { data: [], error: null };
  if (products.error) throw new Error(products.error.message);
  const product = new Map(products.data!.map((x) => [x.id, x]));
  const cost = seesCost(session);
  const removed: string[] = [];
  const lines = items.data!.flatMap((i): Line[] => {
    const x = product.get(i.product_id);
    if (!x?.active) { removed.push(x?.name ?? "Produto"); return []; }
    return [{ id: i.product_id, name: x.name!, sku: String(x.sku), unit: x.unit!, cover: x.cover, available: x.available_quantity!, min: x.min_order_qty ?? 1, cost: cost ? x.cost : null, price: i.list_price,
      quantity: String(i.quantity).replace(".", ","), unitPrice: moneyText(i.unit_price), custom: i.unit_price !== i.list_price }];
  });
  return (
    <div className="space-y-6">
      <Link href={`/admin/negociacoes/${id}`} className="block w-fit text-sm font-medium text-accent-700 hover:underline">Voltar para a proposta</Link>
      <PageHeader title={`Editar ${p.number}`} />
      {removed.length > 0 && <Alert tone="warning">Saíram desta proposta por não estarem mais ativos: {removed.join(", ")}.</Alert>}
      <ProposalEditor id={id} target={`o:${p.opportunity_id ?? id}`} party={p.party_name ?? "Cliente"} targets={[]} lines={lines} limit={settings.max_discount} canApprove={can(session, "pricing.write")} back={`/admin/negociacoes/${id}`}
        terms={{ valid_until: p.valid_until ?? "", payment_terms: p.payment_terms ?? "", delivery_terms: p.delivery_terms ?? "", conditions: p.conditions ?? "", shipping_amount: p.shipping_amount ? moneyText(p.shipping_amount) : "" }} />
    </div>
  );
}
