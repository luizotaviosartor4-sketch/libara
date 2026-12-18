import type { Metadata } from "next";
import { Badge, Card } from "@/components/ui";
import { EmptyState, Table, Td, Th } from "@/components/admin";
import { ConfirmButton, SubmitButton } from "@/components/admin/submit-button";
import { requireStaff } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { formatPercent } from "@/lib/utils/format";
import { deleteQuantityBreakAction, toggleQuantityBreakAction } from "../actions";
import { categoryOptions } from "../../produtos/options";
import { PricingHeader } from "../tabs";
import { BreakForm } from "./break-form";

export const metadata: Metadata = { title: "Descontos por quantidade" };

type Row = { id: string; min_quantity: number; discount_percent: number; active: boolean; product: { name: string; sku: string } | null; category: { name: string } | null };

export default async function QuantityBreaksPage() {
  await requireStaff("pricing.write");
  const supabase = await createClient();
  const [{ data }, categories] = await Promise.all([
    supabase.from("quantity_breaks").select("id, min_quantity, discount_percent, active, product:products(name, sku), category:categories(name)").order("min_quantity"),
    categoryOptions(),
  ]);
  const rows = (data ?? []) as unknown as Row[];
  const label = (r: Row) => (r.product ? `${r.product.name} (${r.product.sku})` : r.category ? `Categoria: ${r.category.name}` : "Todos os produtos");
  const sorted = [...rows].sort((a, b) => label(a).localeCompare(label(b), "pt-BR") || a.min_quantity - b.min_quantity);

  return (
    <div className="space-y-6">
      <PricingHeader active="quantidade" description="Desconto adicional conforme a quantidade na linha do pedido. Vale a maior faixa atingida, com prioridade produto → categoria → geral." />
      <Card className="p-6">
        <h2 className="mb-4 font-semibold text-navy-950">Nova faixa</h2>
        <BreakForm categories={categories} />
      </Card>
      {sorted.length === 0 ? <EmptyState title="Nenhuma faixa por quantidade" /> : (
        <Card className="overflow-hidden">
          <Table>
            <thead><tr><Th>Vale para</Th><Th className="text-right">A partir de</Th><Th className="text-right">Desconto</Th><Th>Situação</Th><Th /></tr></thead>
            <tbody className="divide-y divide-neutral-100">
              {sorted.map((r) => (
                <tr key={r.id}>
                  <Td>{label(r)}</Td>
                  <Td className="text-right tabular-nums">{r.min_quantity} un.</Td>
                  <Td className="text-right font-medium tabular-nums">{formatPercent(r.discount_percent)}</Td>
                  <Td>{r.active ? <Badge tone="green">Ativa</Badge> : <Badge>Inativa</Badge>}</Td>
                  <Td className="text-right">
                    <div className="flex justify-end gap-1">
                      <form action={toggleQuantityBreakAction}>
                        <input type="hidden" name="id" value={r.id} />
                        <input type="hidden" name="active" value={String(!r.active)} />
                        <SubmitButton size="sm" variant="ghost" pendingText="…">{r.active ? "Desativar" : "Ativar"}</SubmitButton>
                      </form>
                      <form action={deleteQuantityBreakAction}>
                        <input type="hidden" name="id" value={r.id} />
                        <ConfirmButton size="sm" variant="ghost" className="text-red-600" message="Excluir esta faixa?">Excluir</ConfirmButton>
                      </form>
                    </div>
                  </Td>
                </tr>
              ))}
            </tbody>
          </Table>
        </Card>
      )}
    </div>
  );
}
