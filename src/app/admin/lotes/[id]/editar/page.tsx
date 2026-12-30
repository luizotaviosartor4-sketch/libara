import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Alert } from "@/components/ui";
import { PageHeader } from "@/components/ui/page-header";
import { can, requireStaff } from "@/lib/auth/session";
import { canEditLot, type LotStatus } from "@/lib/lots";
import { createClient } from "@/lib/supabase/server";
import { categoryOptions, categoryTree, supplierOptions } from "../../../produtos/options";
import { LotForm } from "../../lot-form";

export const metadata: Metadata = { title: "Editar lote" };

export default async function EditLotPage({ params }: { params: Promise<{ id: string }> }) {
  const session = await requireStaff("lots.write");
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const supabase = await createClient();
  const [lot, options] = await Promise.all([supabase.from("v_lots").select("*").eq("id", id).maybeSingle(), supplierOptions(supabase)]);
  if (lot.error) throw new Error(lot.error.message);
  const l = lot.data;
  if (!l) notFound();
  if (!canEditLot(l.status as LotStatus)) redirect(`/admin/lotes/${id}`);
  const categories = await categoryTree(supabase, l.category_id);
  // Fornecedor desativado depois: continua na lista para o lote não perder o vínculo.
  const suppliers = options.some((s) => s.id === l.supplier_id) ? options : [{ id: l.supplier_id!, name: `${l.supplier_name} (inativo)` }, ...options];
  const money = (n: number | null) => (n === null ? "" : n.toLocaleString("pt-BR", { minimumFractionDigits: 2 }));
  const amount = (n: number | null) => (n === null ? "" : n.toLocaleString("pt-BR", { maximumFractionDigits: 3 }));
  const plain = Object.fromEntries(Object.entries(l).filter(([, v]) => typeof v === "string")) as Record<string, string>;
  const review = ["approved", "published"].includes(l.status!) && !can(session, "lots.approve");
  return (
    <div className="space-y-6 lg:max-w-4xl">
      <Link href={`/admin/lotes/${id}`} className="back-link">Voltar para o lote</Link>
      <PageHeader title="Editar lote" description={`${l.number} · ${l.title}`} />
      {review && <Alert tone="warning" title="Este lote já foi aprovado">Se você mudar os dados, ele volta para análise. Só as observações podem mudar sem isso.</Alert>}
      <LotForm id={id} categories={categoryOptions(categories)} suppliers={suppliers} back={`/admin/lotes/${id}`}
        initial={{ ...plain, quantity: amount(l.quantity), min_order_qty: amount(l.min_order_qty), asking_price: money(l.asking_price), min_price: money(l.min_price),
          blocked_channels: l.blocked_channels!.join(","), blocked_states: l.blocked_states!.join(","), blocked_cities: l.blocked_cities!.join(", ") }} />
    </div>
  );
}
