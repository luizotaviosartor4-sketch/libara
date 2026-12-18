import type { Metadata } from "next";
import Link from "next/link";
import { Plus } from "lucide-react";
import { Alert, Badge, ButtonLink, Card } from "@/components/ui";
import { EmptyState, Table, Td, Th } from "@/components/admin";
import { SubmitButton } from "@/components/admin/submit-button";
import { requireStaff } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { formatDateTime, formatPercent } from "@/lib/utils/format";
import { toggleDiscountRuleAction } from "../actions";
import { PricingHeader } from "../tabs";
import { ruleStatus } from "./status";

export const metadata: Metadata = { title: "Descontos e promoções" };

type RuleRow = {
  id: string; name: string; is_promotion: boolean; scope: string; target: string; discount_percent: number;
  min_quantity: number; starts_at: string | null; ends_at: string | null; active: boolean;
  category: { name: string } | null; brand: { name: string } | null; product: { name: string; sku: string } | null;
  tier: { name: string } | null; customer: { legal_name: string; trade_name: string | null } | null;
};

export default async function DiscountRulesPage({ searchParams }: { searchParams: Promise<{ criada?: string }> }) {
  await requireStaff("pricing.write");
  const { criada } = await searchParams;
  const supabase = await createClient();
  const { data } = await supabase.from("discount_rules")
    .select("id, name, is_promotion, scope, target, discount_percent, min_quantity, starts_at, ends_at, active, category:categories(name), brand:brands(name), product:products(name, sku), tier:customer_tiers(name), customer:customers(legal_name, trade_name)")
    .order("active", { ascending: false }).order("created_at", { ascending: false });
  const rules = (data ?? []) as unknown as RuleRow[];

  return (
    <div className="space-y-6">
      <PricingHeader active="descontos" description="Descontos por categoria, marca ou produto, para todos, um nível ou um cliente. Promoções aparecem com selo na loja." />
      {criada && <Alert tone="success">Regra criada.</Alert>}
      <div className="flex justify-end">
        <ButtonLink href="/admin/precos/descontos/nova"><Plus className="h-4 w-4" /> Nova regra</ButtonLink>
      </div>
      {rules.length === 0 ? <EmptyState title="Nenhuma regra de desconto">Crie promoções e condições especiais por categoria, marca, produto ou cliente.</EmptyState> : (
        <Card className="overflow-hidden">
          <Table>
            <thead><tr><Th>Regra</Th><Th>Produtos</Th><Th>Clientes</Th><Th className="text-right">Desconto</Th><Th>Período</Th><Th>Situação</Th><Th /></tr></thead>
            <tbody className="divide-y divide-neutral-100">
              {rules.map((r) => {
                const st = ruleStatus(r);
                return (
                  <tr key={r.id} className="hover:bg-neutral-50/60">
                    <Td>
                      <Link href={`/admin/precos/descontos/${r.id}`} className="font-medium text-neutral-900 hover:text-accent-700">{r.name}</Link>
                      {r.is_promotion && <span className="ml-2"><Badge tone="green">Promoção</Badge></span>}
                    </Td>
                    <Td className="text-neutral-600">
                      {r.scope === "all" ? "Todos" : r.scope === "category" ? `Categoria: ${r.category?.name ?? "—"}` : r.scope === "brand" ? `Marca: ${r.brand?.name ?? "—"}` : `${r.product?.name ?? "—"} (${r.product?.sku ?? ""})`}
                    </Td>
                    <Td className="text-neutral-600">
                      {r.target === "all" ? "Todos" : r.target === "tier" ? `Nível ${r.tier?.name ?? "—"}` : r.customer?.trade_name || r.customer?.legal_name || "—"}
                    </Td>
                    <Td className="text-right font-medium tabular-nums">
                      {formatPercent(r.discount_percent)}
                      {r.min_quantity > 1 && <p className="text-xs font-normal text-neutral-500">a partir de {r.min_quantity} un.</p>}
                    </Td>
                    <Td className="text-xs text-neutral-500">{r.starts_at || r.ends_at ? <>{formatDateTime(r.starts_at)}<br />até {formatDateTime(r.ends_at)}</> : "Sem prazo"}</Td>
                    <Td><Badge tone={st.tone}>{st.label}</Badge></Td>
                    <Td className="text-right">
                      <form action={toggleDiscountRuleAction}>
                        <input type="hidden" name="id" value={r.id} />
                        <input type="hidden" name="active" value={String(!r.active)} />
                        <SubmitButton size="sm" variant="ghost" pendingText="…">{r.active ? "Desativar" : "Ativar"}</SubmitButton>
                      </form>
                    </Td>
                  </tr>
                );
              })}
            </tbody>
          </Table>
        </Card>
      )}
    </div>
  );
}
