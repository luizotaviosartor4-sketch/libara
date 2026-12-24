import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/ui/page-header";
import { requireStaff } from "@/lib/auth/session";
import { leadOptions } from "../../aquisicao/options";
import { SupplierForm } from "../supplier-form";

export const metadata: Metadata = { title: "Novo fornecedor" };

export default async function NewSupplierPage() {
  await requireStaff("suppliers.write");
  const { segments } = await leadOptions();
  return (
    <div className="lg:max-w-4xl space-y-6">
      <Link href="/admin/fornecedores" className="back-link">Voltar para os fornecedores</Link>
      <PageHeader title="Novo fornecedor" description="Só o nome da empresa é obrigatório. O resto pode ser completado depois." />
      <SupplierForm segments={segments} back="/admin/fornecedores" />
    </div>
  );
}
