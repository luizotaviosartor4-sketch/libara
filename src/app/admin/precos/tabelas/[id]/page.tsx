import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Card } from "@/components/ui";
import { EmptyState, PageHeader, Table, Td, Th } from "@/components/admin";
import { ConfirmButton } from "@/components/admin/submit-button";
import { requireStaff } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { formatBRL, formatPercent } from "@/lib/utils/format";
import { deletePriceListAction, removePriceListItemAction } from "../../actions";
import { PriceListForm, PriceListItemForm } from "../price-list-form";

export const metadata: Metadata = { title: "Tabela de preço" };

type Item = { price: number; product: { id: string; sku: string; name: string; base_price: number; active: boolean } };

export default async function PriceListPage({ params }: { params: Promise<{ id: string }> }) {
  await requireStaff("pricing.write");
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const supabase = await createClient();
  const [{ data: list }, { data: items }, { data: customers }] = await Promise.all([
    supabase.from("price_lists").select("*").eq("id", id).maybeSingle(),
    supabase.from("price_list_items").select("price, product:products(id, sku, name, base_price, active)").eq("price_list_id", id),
    supabase.from("customers").select("id, legal_name, trade_name").eq("price_list_id", id).order("legal_name"),
  ]);
  if (!list) notFound();
  const l = list as { id: string; name: string; description: string | null; valid_from: string | null; valid_to: string | null; active: boolean };
  const rows = ((items ?? []) as unknown as Item[]).sort((a, b) => a.product.name.localeCompare(b.product.name, "pt-BR"));

  return (
    <div className="space-y-6">
      <PageHeader title={l.name} back={{ href: "/admin/precos/tabelas", label: "Tabelas de preço" }}
        actions={
          <form action={deletePriceListAction}>
            <input type="hidden" name="id" value={l.id} />
            <ConfirmButton variant="outline" size="sm" className="text-red-600" message="Excluir esta tabela? Os clientes vinculados voltam ao preço de tabela do produto.">
              Excluir tabela
            </ConfirmButton>
          </form>
        } />
      <Card className="p-6"><PriceListForm list={l} /></Card>

      <Card className="space-y-4 p-6">
        <div>
          <h2 className="font-semibold text-navy-950">Produtos nesta tabela</h2>
          <p className="mt-1 text-sm text-neutral-500">Produtos fora da lista usam o preço de tabela normal. Níveis, promoções e faixas de quantidade continuam valendo sobre este preço.</p>
        </div>
        <PriceListItemForm listId={l.id} />
        {rows.length === 0 ? <EmptyState title="Nenhum produto com preço especial" /> : (
          <Table>
            <thead><tr><Th>Produto</Th><Th className="text-right">Preço de tabela</Th><Th className="text-right">Preço nesta tabela</Th><Th className="text-right">Diferença</Th><Th /></tr></thead>
            <tbody className="divide-y divide-neutral-100">
              {rows.map((r) => {
                const diff = Number(r.product.base_price) > 0 ? (Number(r.price) / Number(r.product.base_price) - 1) * 100 : 0;
                return (
                  <tr key={r.product.id}>
                    <Td>
                      <Link href={`/admin/produtos/${r.product.id}`} className="font-medium text-neutral-900 hover:text-accent-700">{r.product.name}</Link>
                      <p className="text-xs text-neutral-500">SKU {r.product.sku}{!r.product.active && " · inativo"}</p>
                    </Td>
                    <Td className="text-right tabular-nums text-neutral-500">{formatBRL(r.product.base_price)}</Td>
                    <Td className="text-right font-medium tabular-nums">{formatBRL(r.price)}</Td>
                    <Td className={`text-right tabular-nums ${diff < 0 ? "text-accent-700" : diff > 0 ? "text-amber-700" : ""}`}>{diff > 0 ? "+" : ""}{formatPercent(diff.toFixed(1))}</Td>
                    <Td className="text-right">
                      <form action={removePriceListItemAction}>
                        <input type="hidden" name="price_list_id" value={l.id} />
                        <input type="hidden" name="product_id" value={r.product.id} />
                        <ConfirmButton size="sm" variant="ghost" className="text-red-600" message="Remover este produto da tabela?">Remover</ConfirmButton>
                      </form>
                    </Td>
                  </tr>
                );
              })}
            </tbody>
          </Table>
        )}
      </Card>

      <Card className="p-6">
        <h2 className="font-semibold text-navy-950">Clientes com esta tabela</h2>
        {((customers ?? []) as { id: string; legal_name: string; trade_name: string | null }[]).length === 0 ? (
          <p className="mt-2 text-sm text-neutral-500">Nenhum cliente vinculado. Vincule pela página do cliente, em Condições comerciais.</p>
        ) : (
          <ul className="mt-3 flex flex-wrap gap-2">
            {((customers ?? []) as { id: string; legal_name: string; trade_name: string | null }[]).map((c) => (
              <li key={c.id}><Link href={`/admin/clientes/${c.id}`} className="inline-block rounded-full bg-neutral-100 px-3 py-1 text-sm hover:bg-neutral-200">{c.trade_name || c.legal_name}</Link></li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
