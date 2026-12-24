"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { dbErrorMessage, textValues, type ActionState } from "@/lib/actions/result";
import { requireStaff } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { customerSchema, dealSchema } from "@/lib/validation/leads";
import { fieldErrors } from "@/lib/validation/schemas";

const schema = z.object({
  customer_id: z.string().uuid(),
  status: z.enum(["approved", "rejected", "blocked"]),
  reason: z.string().trim().max(500).optional(),
});

export type StatusActionState = { error?: string; ok?: boolean };

export async function setCustomerStatusAction(_prev: StatusActionState, formData: FormData): Promise<StatusActionState> {
  await requireStaff("customers.approve");
  const parsed = schema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: "Dados inválidos." };
  if (parsed.data.status !== "approved" && !parsed.data.reason) return { error: "Informe o motivo." };

  const supabase = await createClient();
  // A função no banco checa a permissão de novo, audita e notifica o cliente.
  const { error } = await supabase.rpc("set_customer_status", {
    p_customer: parsed.data.customer_id,
    p_status: parsed.data.status,
    p_reason: parsed.data.reason,
  });
  if (error) return { error: error.message };

  revalidatePath("/admin", "layout");
  return { ok: true };
}

const DENIED = "Cliente não encontrado ou sem permissão para alterá-lo.";

export async function updateCustomerAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireStaff("customers.write");
  const values = textValues(formData);
  const id = z.string().uuid().safeParse(values.id);
  if (!id.success) return { error: DENIED, values };
  const parsed = customerSchema.safeParse(values);
  if (!parsed.success) return { fields: fieldErrors(parsed.error), values };

  const supabase = await createClient();
  const { data, error } = await supabase.from("customers").update(parsed.data).eq("id", id.data).select("id");
  if (error) return { error: dbErrorMessage(error), values };
  if (!data.length) return { error: DENIED, values };
  revalidatePath("/admin", "layout");
  redirect(`/admin/clientes/${id.data}`);
}

/** Nova negociação de um cliente: entra no funil na etapa escolhida. */
export async function createDealAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const session = await requireStaff("sales.write");
  const values = textValues(formData);
  const parsed = dealSchema.safeParse(values);
  if (!parsed.success) return { fields: fieldErrors(parsed.error), values };

  const supabase = await createClient();
  const { data: customer } = await supabase.from("customers").select("assigned_seller_id").eq("id", parsed.data.customer_id).maybeSingle();
  if (!customer) return { error: DENIED, values };
  const { error } = await supabase.from("opportunities").insert({ ...parsed.data, owner_id: customer.assigned_seller_id ?? session.userId });
  if (error) return { error: dbErrorMessage(error), values };
  revalidatePath("/admin", "layout");
  return { ok: true, message: "Negociação criada. Ela já está no funil." };
}

/** Muda o preço que o cliente vê: exige a permissão de preços, além da de clientes (conferida no banco). */
export async function setTierAction(customer: string, tier: string): Promise<ActionState> {
  await requireStaff("pricing.write");
  if (!z.string().uuid().safeParse(customer).success || !z.string().uuid().safeParse(tier).success) return { error: DENIED };
  const { data, error } = await (await createClient()).from("customers").update({ tier_id: tier }).eq("id", customer).select("id");
  if (error) return { error: dbErrorMessage(error) };
  if (!data.length) return { error: DENIED };
  revalidatePath("/admin", "layout");
  return { ok: true, message: "Nível salvo. O preço dele na loja já mudou." };
}
