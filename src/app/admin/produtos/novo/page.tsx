import type { Metadata } from "next";
import { Alert } from "@/components/ui";
import { PageHeader } from "@/components/admin";
import { requireStaff } from "@/lib/auth/session";
import { brandOptions, categoryOptions } from "../options";
import { EMPTY_PRODUCT, ProductForm } from "../product-form";

export const metadata: Metadata = { title: "Novo produto" };

export default async function NewProductPage() {
  await requireStaff("products.write");
  const [categories, brands] = await Promise.all([categoryOptions(), brandOptions()]);
  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <PageHeader title="Novo produto" back={{ href: "/admin/produtos", label: "Produtos" }} />
      <Alert tone="info">
        O produto nasce com estoque zero. O saldo entra por uma movimentação de estoque (entrada de mercadoria),
        que também calcula o custo médio. As fotos são enviadas depois de salvar.
      </Alert>
      <ProductForm product={EMPTY_PRODUCT} categories={categories} brands={brands} />
    </div>
  );
}
