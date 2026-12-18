import type { Metadata } from "next";
import Link from "next/link";
import { Badge, Card } from "@/components/ui";
import { EmptyState, Table, Td, Th } from "@/components/admin";
import { requireStaff } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { formatDate } from "@/lib/utils/format";
import { PricingHeader } from "../tabs";
import { PriceListForm } from "./price-list-form";

export const metadata: Metadata = { title: "Tabelas de preço" };

type Row = { id: string; name: string; description: string | null; valid_from: string | null; valid_to: string | null; active: boolean; items: { count: number }[]; customers: { count: number }[] };

export default async function PriceListsPage() {
  await requireStaff("pricing.write");
  const supabase = await createClient();
  const { data } = await supabase.from("price_lists")
    .select("id, name, description, valid_from, valid_to, active, items:price_list_items(count), customers(count)")
    .order("name");
  const lists = (data ?? []) as unknown as Row[];
  const today = new Date().toISOString().slice(0, 10);

  return (
    <div className="space-y-6">
      <PricingHeader active="tabelas" description="Preços personalizados por produto. Vincule a tabela a clientes específicos no cadastro deles." />
      <Card className="p-6">
        <h2 className="mb-4 font-semibold text-navy-950">Nova tabela de preço</h2>
        <PriceListForm />
      </Card>
      {lists.length === 0 ? (
        <EmptyState title="Nenhuma tabela de preço">Sem tabela, todos os clientes partem do preço de tabela do produto.</EmptyState>
      ) : (
        <Card className="overflow-hidden">
          <Table>
            <thead><tr><Th>Tabela</Th><Th>Vigência</Th><Th className="text-right">Produtos</Th><Th className="text-right">Clientes</Th><Th>Situação</Th></tr></thead>
            <tbody className="divide-y divide-neutral-100">
              {lists.map((l) => {
                const expired = l.valid_to && l.valid_to < today;
                const scheduled = l.valid_from && l.valid_from > today;
                return (
                  <tr key={l.id} className="hover:bg-neutral-50/60">
                    <Td>
                      <Link href={`/admin/precos/tabelas/${l.id}`} className="font-medium text-neutral-900 hover:text-accent-700">{l.name}</Link>
                      {l.description && <p className="text-xs text-neutral-500">{l.description}</p>}
                    </Td>
                    <Td className="text-neutral-600">{l.valid_from || l.valid_to ? `${formatDate(l.valid_from)} a ${formatDate(l.valid_to)}` : "Sem prazo"}</Td>
                    <Td className="text-right tabular-nums">{l.items[0]?.count ?? 0}</Td>
                    <Td className="text-right tabular-nums">{l.customers[0]?.count ?? 0}</Td>
                    <Td>{!l.active ? <Badge>Inativa</Badge> : expired ? <Badge tone="red">Vencida</Badge> : scheduled ? <Badge tone="amber">Agendada</Badge> : <Badge tone="green">Em vigor</Badge>}</Td>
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
