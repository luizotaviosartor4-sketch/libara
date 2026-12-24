"use server";

import { randomBytes } from "node:crypto";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { dbErrorMessage, type ActionState } from "@/lib/actions/result";
import { requireStaff } from "@/lib/auth/session";
import { env } from "@/lib/env";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { fieldErrors } from "@/lib/validation/schemas";

export type AccessState = ActionState & { created?: { name: string; email: string; password: string; url: string } };
const schema = z.object({ customer: z.string().uuid(), name: z.string().trim().min(2, "Informe o nome").max(120), email: z.string().trim().toLowerCase().email("E-mail inválido").max(200) });
const newPassword = () => `${randomBytes(9).toString("base64url")}7a`;
const NO_KEY = "Falta configurar SUPABASE_SERVICE_ROLE_KEY na Vercel para criar acessos.";
function adminClient() { try { return createAdminClient(); } catch { return null; } }

/**
 * Login da loja para um cliente que já está no cadastro. Usa a service role (o Auth exige), por isso
 * a permissão e o cliente são conferidos antes, com a sessão de quem está criando.
 */
export async function createAccessAction(input: z.input<typeof schema>): Promise<AccessState> {
  await requireStaff("customers.write");
  const parsed = schema.safeParse(input);
  if (!parsed.success) return { fields: fieldErrors(parsed.error) };
  const { customer, name, email } = parsed.data;
  const supabase = await createClient();
  const { data: found, error: readError } = await supabase.from("customers").select("id, phone, status").eq("id", customer).maybeSingle();
  if (readError) return { error: dbErrorMessage(readError) };
  if (!found) return { error: "Cliente não encontrado." };
  if (found.status !== "approved") return { error: "Aprove o cadastro antes de liberar a loja." };
  const admin = adminClient();
  if (!admin) return { error: NO_KEY };

  const password = newPassword();
  const { data, error } = await admin.auth.admin.createUser({
    email, password, email_confirm: true,
    app_metadata: { invite_customer_id: customer }, // lido por handle_new_user: liga o login a esta empresa
    user_metadata: { contact_name: name, phone: found.phone },
  });
  let user = data.user?.id;
  if (error?.code === "email_exists") {
    // Só reaproveita um login de lojista que foi retirado de uma empresa e está solto.
    const { data: old } = await admin.from("profiles").select("id, kind, customer_users(customer_id)").eq("email", email).maybeSingle();
    if (!old || old.kind !== "customer" || [old.customer_users].flat().filter(Boolean).length) return { fields: { email: "Este e-mail já tem um acesso" } };
    const linked = await supabase.from("customer_users").insert({ customer_id: customer, user_id: old.id });
    if (linked.error) return { error: dbErrorMessage(linked.error) };
    const changed = await admin.auth.admin.updateUserById(old.id, { password });
    if (changed.error) return { error: "O acesso foi ligado, mas a senha não mudou. Toque em Nova senha." };
    user = old.id;
  } else if (error) {
    console.error("[acesso] createUser", error.code, error.message);
    return { error: "Não foi possível criar o acesso. Tente novamente." };
  }
  await supabase.rpc("log_action", { p_action: "customer.access_create", p_entity: "customers", p_entity_id: customer, p_metadata: { user: user! } });
  revalidatePath("/admin", "layout");
  return { ok: true, created: { name, email, password, url: `${env.siteUrl}/entrar` } };
}

/** Confere, com a sessão da equipe, que o login é mesmo desta empresa. */
async function access(customer: string, user: string) {
  if (!z.string().uuid().safeParse(customer).success || !z.string().uuid().safeParse(user).success) return null;
  const { data } = await (await createClient()).from("customer_users").select("user_id, profiles(full_name, email, kind)").eq("customer_id", customer).eq("user_id", user).maybeSingle();
  return data?.profiles?.kind === "customer" ? { name: data.profiles.full_name, email: String(data.profiles.email) } : null;
}

export async function resetAccessAction(customer: string, user: string): Promise<AccessState> {
  await requireStaff("customers.write");
  const person = await access(customer, user);
  if (!person) return { error: "Acesso não encontrado." };
  const admin = adminClient();
  if (!admin) return { error: NO_KEY };
  const password = newPassword();
  const { error } = await admin.auth.admin.updateUserById(user, { password });
  if (error) { console.error("[acesso] updateUser", error.code, error.message); return { error: "Não foi possível trocar a senha. Tente novamente." }; }
  await (await createClient()).rpc("log_action", { p_action: "customer.access_reset", p_entity: "customers", p_entity_id: customer, p_metadata: { user } });
  return { ok: true, created: { ...person, password, url: `${env.siteUrl}/entrar` } };
}

/** Desliga o login da empresa: vale na próxima tela que a pessoa abrir. */
export async function removeAccessAction(customer: string, user: string): Promise<ActionState> {
  await requireStaff("customers.write");
  if (!(await access(customer, user))) return { error: "Acesso não encontrado." };
  const supabase = await createClient();
  const { error } = await supabase.from("customer_users").delete().eq("customer_id", customer).eq("user_id", user);
  if (error) return { error: dbErrorMessage(error) };
  await supabase.rpc("log_action", { p_action: "customer.access_remove", p_entity: "customers", p_entity_id: customer, p_metadata: { user } });
  revalidatePath("/admin", "layout");
  return { ok: true, message: "Acesso retirado." };
}
