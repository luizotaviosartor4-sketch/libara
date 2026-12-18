import type { Metadata } from "next";
import { Alert, Card } from "@/components/ui";
import { requireStaff } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { PricingHeader } from "./tabs";
import { TierForm, type Tier } from "./tier-form";

export const metadata: Metadata = { title: "Preços e condições" };

export default async function TiersPage() {
  await requireStaff("pricing.write");
  const supabase = await createClient();
  const [{ data: tiers }, { data: customers }] = await Promise.all([
    supabase.from("customer_tiers").select("*").order("sort_order"),
    supabase.from("customers").select("tier_id").eq("status", "approved"),
  ]);
  const count = new Map<string, number>();
  for (const c of (customers ?? []) as { tier_id: string | null }[]) if (c.tier_id) count.set(c.tier_id, (count.get(c.tier_id) ?? 0) + 1);

  return (
    <div className="space-y-6">
      <PricingHeader active="niveis" description="Como o preço final é calculado e as condições de cada nível de cliente." />
      <Alert tone="info" title="Como o preço é calculado">
        <ol className="ml-4 list-decimal space-y-0.5">
          <li>Preço de lista: o da tabela de preço do cliente, se houver; senão, o preço de tabela do produto.</li>
          <li>Descontos em cascata: nível do cliente → a melhor regra de desconto/promoção aplicável (elas não somam entre si) → faixa por quantidade.</li>
          <li>O desconto total respeita o teto configurado. Loja, carrinho e pedido usam a mesma função no banco.</li>
        </ol>
      </Alert>
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        {((tiers ?? []) as Tier[]).map((t) => (
          <Card key={t.id} className="p-5"><TierForm tier={t} customers={count.get(t.id) ?? 0} /></Card>
        ))}
      </div>
    </div>
  );
}
