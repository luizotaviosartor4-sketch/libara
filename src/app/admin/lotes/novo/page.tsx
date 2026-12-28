import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/ui/page-header";
import { requireStaff } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { categoryOptions, categoryTree, supplierOptions } from "../../produtos/options";
import { LotForm } from "../lot-form";

export const metadata: Metadata = { title: "Novo lote" };

export default async function NewLotPage({ searchParams }: { searchParams: Promise<{ fornecedor?: string | string[] }> }) {
  await requireStaff("lots.write");
  const { fornecedor } = await searchParams;
  const supabase = await createClient();
  const [categories, suppliers] = await Promise.all([categoryTree(supabase), supplierOptions(supabase)]);
  const chosen = suppliers.find((s) => s.id === fornecedor)?.id;
  const back = chosen ? `/admin/fornecedores/${chosen}` : "/admin/lotes";
  return (
    <div className="space-y-6 lg:max-w-4xl">
      <Link href={back} className="back-link">{chosen ? "Voltar para o fornecedor" : "Voltar para os lotes"}</Link>
      <PageHeader title="Novo lote" description="Salve com o que você já sabe. As fotos entram no próximo passo." />
      <LotForm initial={chosen ? { supplier_id: chosen } : {}} categories={categoryOptions(categories)} suppliers={suppliers} back={back} />
    </div>
  );
}
