import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/ui/page-header";
import { requireStaff } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { categoryTree } from "../../produtos/options";
import { buyerTarget } from "../buyer-target";
import { BuyerForm } from "./form";

export const metadata: Metadata = { title: "O que a loja procura" };

export default async function BuyerProfilePage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await requireStaff("crm.write");
  const supabase = await createClient();
  const [t, categories] = await Promise.all([buyerTarget(supabase, await searchParams), categoryTree(supabase)]);
  const b = t.profile, text = (n: number | null | undefined, digits = 0) => (n == null ? "" : n.toLocaleString("pt-BR", { minimumFractionDigits: digits, maximumFractionDigits: 3 }));
  return (
    <div className="space-y-6 lg:max-w-4xl">
      <Link href={t.back} className="back-link">Voltar para a loja</Link>
      <PageHeader title="O que a loja procura" description={t.name} />
      <BuyerForm target={t.target} id={t.id} back={t.back} categories={categories.map((c) => [c.id, c.name] as const)}
        initial={{
          category_ids: b?.category_ids ?? [], conditions: b?.conditions ?? [], states: b?.states ?? [], channels: b?.channels ?? [], looking: b?.looking ?? true,
          budget: text(b?.budget, 2), min_quantity: text(b?.min_quantity), target_margin_pct: text(b?.target_margin_pct), max_turnover_days: text(b?.max_turnover_days),
          freight: b?.freight ?? "", payment_terms: b?.payment_terms ?? "", notes: b?.notes ?? "",
        }} />
    </div>
  );
}
