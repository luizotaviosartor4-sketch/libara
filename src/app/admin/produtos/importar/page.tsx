import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/ui/page-header";
import { can, requireStaff } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { categoryOptions, categoryTree, supplierOptions } from "../options";
import { ImportProducts } from "./import-products";

export const metadata: Metadata = { title: "Importar produtos" };
// 500 produtos de uma vez levam alguns segundos.
export const maxDuration = 60;

export default async function ImportProductsPage() {
  const session = await requireStaff("products.write");
  const supabase = await createClient();
  const [categories, suppliers] = await Promise.all([categoryTree(supabase), can(session, "suppliers.write") ? supplierOptions(supabase) : []]);
  return (
    <div className="space-y-6 lg:max-w-3xl">
      <Link href="/admin/produtos" className="back-link">Voltar para os produtos</Link>
      <PageHeader title="Importar produtos" description="Traga a lista em Excel, CSV ou PDF. Você confere tudo antes de cadastrar." />
      <ImportProducts categories={categoryOptions(categories)} suppliers={suppliers} canStock={can(session, "inventory.write")} />
    </div>
  );
}
