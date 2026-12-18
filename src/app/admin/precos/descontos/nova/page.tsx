import type { Metadata } from "next";
import { Card } from "@/components/ui";
import { PageHeader } from "@/components/admin";
import { requireStaff } from "@/lib/auth/session";
import { ruleOptions } from "../options";
import { RuleForm } from "../rule-form";

export const metadata: Metadata = { title: "Nova regra de desconto" };

export default async function NewRulePage() {
  await requireStaff("pricing.write");
  const opts = await ruleOptions();
  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <PageHeader title="Nova regra de desconto" back={{ href: "/admin/precos/descontos", label: "Descontos e promoções" }} />
      <Card className="p-6">
        <RuleForm {...opts} rule={{
          name: "", description: "", is_promotion: false, scope: "all", category_id: null, brand_id: null, product_sku: null,
          target: "all", tier_id: null, customer_id: null, discount_percent: null, min_quantity: 1, starts_at: "", ends_at: "", active: true,
        }} />
      </Card>
    </div>
  );
}
