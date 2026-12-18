"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireStaff } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import type { ActionState } from "@/components/admin";
import { dbError, formObject, invalid } from "@/lib/forms";
import { buyerInviteSchema, customerCommercialSchema, customerNoteSchema } from "@/lib/validation/catalog";
import { createAdminClient } from "@/lib/supabase/admin";
import { env } from "@/lib/env";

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
    p_reason: parsed.data.reason ?? null,
  });
  if (error) return { error: error.message };

  revalidatePath("/admin/clientes", "layout");
  revalidatePath("/admin");
  return { ok: true };
}

/* ------------------------------------------------------------------------------
   Detalhe do cliente (Etapa 2): condições comerciais, notas e compradores.
   ------------------------------------------------------------------------------ */

export async function saveCommercialAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireStaff("customers.write");
  const parsed = customerCommercialSchema.safeParse(formObject(formData));
  if (!parsed.success) return invalid(parsed.error);
  const { customer_id, ...row } = parsed.data;
  const supabase = await createClient();
  const { error } = await supabase.from("customers").update(row).eq("id", customer_id);
  if (error) return dbError(error);
  revalidatePath(`/admin/clientes/${customer_id}`);
  return { ok: true, message: "Condições comerciais salvas." };
}

export async function addNoteAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireStaff("customers.write");
  const parsed = customerNoteSchema.safeParse(formObject(formData));
  if (!parsed.success) return invalid(parsed.error);
  const supabase = await createClient();
  const { error } = await supabase.from("customer_notes").insert(parsed.data);
  if (error) return dbError(error);
  revalidatePath(`/admin/clientes/${parsed.data.customer_id}`);
  return { ok: true };
}

export async function deleteNoteAction(formData: FormData) {
  await requireStaff("customers.write");
  const id = z.string().uuid().parse(formData.get("id"));
  const customerId = z.string().uuid().parse(formData.get("customer_id"));
  const supabase = await createClient();
  await supabase.from("customer_notes").delete().eq("id", id); // RLS: só o autor
  revalidatePath(`/admin/clientes/${customerId}`);
}

/**
 * Convida um comprador adicional para a empresa. O usuário é criado pela service role
 * com app_metadata.invite_customer_id (que só o servidor consegue gravar); o trigger
 * handle_new_user vincula o login à empresa. Em seguida o comprador recebe um e-mail
 * para definir a própria senha.
 */
export async function inviteBuyerAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireStaff("customers.write");
  const parsed = buyerInviteSchema.safeParse(formObject(formData));
  if (!parsed.success) return invalid(parsed.error);
  const { customer_id, email, full_name, phone } = parsed.data;

  const supabase = await createClient();
  const { data: customer } = await supabase.from("customers").select("id").eq("id", customer_id).maybeSingle();
  if (!customer) return { error: "Cliente não encontrado." };

  let admin;
  try {
    admin = createAdminClient();
  } catch {
    return { error: "Convite indisponível: configure SUPABASE_SERVICE_ROLE_KEY no servidor." };
  }

  const { error } = await admin.auth.admin.createUser({
    email,
    email_confirm: true,
    app_metadata: { invite_customer_id: customer_id },
    user_metadata: { full_name, phone },
  });
  if (error) {
    if (/already|registered|exists/i.test(error.message)) return { error: "Este e-mail já tem cadastro na LIBARA.", errors: { email: "E-mail já cadastrado" } };
    return { error: error.message };
  }

  // E-mail para o comprador criar a senha (mesmo fluxo da recuperação de senha).
  await supabase.auth.resetPasswordForEmail(email, { redirectTo: `${env.siteUrl}/auth/callback?next=/redefinir-senha` });
  await supabase.rpc("log_action", {
    p_action: "customer.buyer.invited", p_entity: "customers", p_entity_id: customer_id, p_metadata: { email },
  });
  revalidatePath(`/admin/clientes/${customer_id}`);
  return { ok: true, message: `Convite enviado para ${email}.` };
}

/** Remove o acesso de um comprador adicional (o responsável principal não pode ser removido). */
export async function removeBuyerAction(formData: FormData) {
  await requireStaff("customers.write");
  const customerId = z.string().uuid().parse(formData.get("customer_id"));
  const userId = z.string().uuid().parse(formData.get("user_id"));
  const supabase = await createClient();
  const { data: link } = await supabase.from("customer_users").select("is_owner")
    .eq("customer_id", customerId).eq("user_id", userId).maybeSingle();
  if (!link || (link as { is_owner: boolean }).is_owner) return;
  const admin = createAdminClient();
  await admin.auth.admin.deleteUser(userId); // remove perfil e vínculo em cascata
  await supabase.rpc("log_action", {
    p_action: "customer.buyer.removed", p_entity: "customers", p_entity_id: customerId, p_metadata: { user_id: userId },
  });
  revalidatePath(`/admin/clientes/${customerId}`);
}
