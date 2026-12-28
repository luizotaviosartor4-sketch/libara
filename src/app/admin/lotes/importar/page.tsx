import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/ui/page-header";
import { requireStaff } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { categoryOptions, categoryTree, supplierOptions } from "../../produtos/options";
import { ImportLots } from "./import-lots";

export const metadata: Metadata = { title: "Importar lotes" };

export default async function ImportLotsPage() {
  await requireStaff("lots.write");
  const supabase = await createClient();
  const [categories, suppliers] = await Promise.all([categoryTree(supabase), supplierOptions(supabase)]);
  return (
    <div className="space-y-6 lg:max-w-3xl">
      <Link href="/admin/lotes" className="back-link">Voltar para os lotes</Link>
      <PageHeader title="Importar lotes" description="Traga a lista do fornecedor do Excel ou do Google Planilhas. Você confere tudo antes de cadastrar." />
      <ImportLots categories={categoryOptions(categories)} suppliers={suppliers} />
    </div>
  );
}
