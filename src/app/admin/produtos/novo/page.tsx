import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/ui/page-header";
import { can, requireStaff } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { seesCost } from "../access";
import { brandNames, categoryOptions, categoryTree, supplierOptions } from "../options";
import { ProductForm } from "../product-form";

export const metadata: Metadata = { title: "Novo produto" };

export default async function NewProductPage() {
  const session = await requireStaff("products.write");
  const supabase = await createClient();
  const [categories, brands, suppliers] = await Promise.all([categoryTree(supabase), brandNames(supabase), can(session, "suppliers.write") ? supplierOptions(supabase) : undefined]);
  return (
    <div className="lg:max-w-4xl space-y-6">
      <Link href="/admin/produtos" className="back-link">Voltar para os produtos</Link>
      <PageHeader title="Novo produto" description="Só nome e preço de venda são obrigatórios. As fotos entram no próximo passo." />
      <ProductForm categories={categoryOptions(categories)} brands={brands} suppliers={suppliers} cost={seesCost(session) ? "edit" : "hidden"} back="/admin/produtos" />
    </div>
  );
}
