"use server";

import { randomBytes } from "node:crypto";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { AccessState } from "@/components/access-card";
import { dbErrorMessage, type ActionState } from "@/lib/actions/result";
import { requireStaff } from "@/lib/auth/session";
import { env } from "@/lib/env";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { fieldErrors } from "@/lib/validation/schemas";

const uuid = z.string().uuid();
const schema = z.object({ owner: uuid, name: z.string().trim().min(2, "Informe o nome").max(120), email: z.string().trim().toLowerCase().email("E-mail inválido").max(200) });
const newPassword = () => `${randomBytes(9).toString("base64url")}7a`;
const NO_KEY = "Falta configurar SUPABASE_SERVICE_ROLE_KEY na Vercel para criar acessos.";
function adminClient() { try { return createAdminClient(); } catch { return null; } }

/**
 * Login da área do fornecedor. Usa a service role (o Auth exige), por isso a permissão e o
 * fornecedor são conferidos antes, com a sessão de quem está criando.
 */
export async function createSupplierAccessAction(input: z.input<typeof schema>): Promise<AccessState> {
  await requireStaff("suppliers.write");
  const parsed = schema.safeParse(input);
  if (!parsed.success) return { fields: fieldErrors(parsed.error) };
  const { owner, name, email } = parsed.data;
  const supabase = await createClient();
  const { data: found, error: readError } = await supabase.from("suppliers").select("id, active, phone, whatsapp").eq("id", owner).maybeSingle();
  if (readError) return { error: dbErrorMessage(readError) };
  if (!found) return { error: "Fornecedor não encontrado." };
  if (!found.active) return { error: "Reative o fornecedor antes de liberar o acesso." };
  const admin = adminClient();
  if (!admin) return { error: NO_KEY };

  const password = newPassword();
  const { data, error } = await admin.auth.admin.createUser({
    email, password, email_confirm: true,
    app_metadata: { invite_supplier_id: owner }, // lido por handle_supplier_invite: liga o login a este fornecedor
    user_metadata: { contact_name: name, phone: found.whatsapp ?? found.phone },
  });
  let user = data.user?.id;
  if (error?.code === "email_exists") {
    // Só reaproveita um login de fornecedor que foi retirado e está solto. Lojista e equipe usam outro e-mail.
    const { data: old } = await admin.from("profiles").select("id, kind, supplier_users(supplier_id)").eq("email", email).maybeSingle();
    if (!old || old.kind !== "supplier" || [old.supplier_users].flat().filter(Boolean).length) return { fields: { email: "Este e-mail já tem um acesso. Use outro." } };
    const linked = await supabase.from("supplier_users").insert({ supplier_id: owner, user_id: old.id });
    if (linked.error) return { error: dbErrorMessage(linked.error) };
    const changed = await admin.auth.admin.updateUserById(old.id, { password });
    if (changed.error) return { error: "O acesso foi ligado, mas a senha não mudou. Toque em Nova senha." };
    user = old.id;
  } else if (error) {
    console.error("[acesso] createUser", error.code, error.message);
    return { error: "Não foi possível criar o acesso. Tente novamente." };
  }
  await supabase.rpc("log_action", { p_action: "supplier.access_create", p_entity: "suppliers", p_entity_id: owner, p_metadata: { user: user! } });
  revalidatePath("/admin", "layout");
  return { ok: true, created: { name, email, password, url: `${env.siteUrl}/entrar` } };
}

/** Confere, com a sessão da equipe, que o login é mesmo deste fornecedor. */
async function access(supplier: string, user: string) {
  if (!uuid.safeParse(supplier).success || !uuid.safeParse(user).success) return null;
  const { data } = await (await createClient()).from("supplier_users").select("user_id, profiles(full_name, email, kind)").eq("supplier_id", supplier).eq("user_id", user).maybeSingle();
  return data?.profiles?.kind === "supplier" ? { name: data.profiles.full_name, email: String(data.profiles.email) } : null;
}

export async function resetSupplierAccessAction(supplier: string, user: string): Promise<AccessState> {
  await requireStaff("suppliers.write");
  const person = await access(supplier, user);
  if (!person) return { error: "Acesso não encontrado." };
  const admin = adminClient();
  if (!admin) return { error: NO_KEY };
  const password = newPassword();
  const { error } = await admin.auth.admin.updateUserById(user, { password });
  if (error) { console.error("[acesso] updateUser", error.code, error.message); return { error: "Não foi possível trocar a senha. Tente novamente." }; }
  await (await createClient()).rpc("log_action", { p_action: "supplier.access_reset", p_entity: "suppliers", p_entity_id: supplier, p_metadata: { user } });
  return { ok: true, created: { ...person, password, url: `${env.siteUrl}/entrar` } };
}

/** Desliga o login do fornecedor: vale na próxima tela que a pessoa abrir. */
export async function removeSupplierAccessAction(supplier: string, user: string): Promise<ActionState> {
  await requireStaff("suppliers.write");
  if (!(await access(supplier, user))) return { error: "Acesso não encontrado." };
  const supabase = await createClient();
  const { error } = await supabase.from("supplier_users").delete().eq("supplier_id", supplier).eq("user_id", user);
  if (error) return { error: dbErrorMessage(error) };
  await supabase.rpc("log_action", { p_action: "supplier.access_remove", p_entity: "suppliers", p_entity_id: supplier, p_metadata: { user } });
  revalidatePath("/admin", "layout");
  return { ok: true, message: "Acesso retirado." };
}
