import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Badge, Card } from "@/components/ui";
import { PageHeader } from "@/components/admin";
import { ConfirmButton } from "@/components/admin/submit-button";
import { requireStaff } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { toLocalInput } from "@/lib/utils/format";
import { deleteDiscountRuleAction } from "../../actions";
import { ruleOptions } from "../options";
import { ruleStatus } from "../status";
import { RuleForm, type RuleValues } from "../rule-form";

export const metadata: Metadata = { title: "Regra de desconto" };

export default async function EditRulePage({ params }: { params: Promise<{ id: string }> }) {
  await requireStaff("pricing.write");
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const supabase = await createClient();
  const [{ data }, opts] = await Promise.all([
    supabase.from("discount_rules").select("*, product:products(sku)").eq("id", id).maybeSingle(),
    ruleOptions(),
  ]);
  if (!data) notFound();
  const r = data as Omit<RuleValues, "product_sku" | "starts_at" | "ends_at"> & { id: string; starts_at: string | null; ends_at: string | null; product: { sku: string } | null };
  const st = ruleStatus(r);

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <PageHeader title={r.name} back={{ href: "/admin/precos/descontos", label: "Descontos e promoções" }}
        actions={
          <>
            <Badge tone={st.tone}>{st.label}</Badge>
            <form action={deleteDiscountRuleAction}>
              <input type="hidden" name="id" value={r.id} />
              <ConfirmButton size="sm" variant="outline" className="text-red-600" message="Excluir esta regra? Pedidos já feitos não mudam.">Excluir</ConfirmButton>
            </form>
          </>
        } />
      <Card className="p-6">
        <RuleForm {...opts} rule={{ ...r, product_sku: r.product?.sku ?? null, starts_at: toLocalInput(r.starts_at), ends_at: toLocalInput(r.ends_at) }} />
      </Card>
    </div>
  );
}
