"use server";

import { randomBytes } from "node:crypto";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { dbErrorMessage, textValues, type ActionState } from "@/lib/actions/result";
import { PERMISSIONS, STAFF_ROLES } from "@/lib/auth/permissions";
import { requireStaff } from "@/lib/auth/session";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { newStaffSchema, staffSchema } from "@/lib/validation/admin";
import { fieldErrors } from "@/lib/validation/schemas";

const roleSchema = z.enum(STAFF_ROLES, { message: "Escolha um perfil" });

export type NewStaffState = ActionState & { created?: { name: string; email: string; password: string } };

/**
 * Cria o acesso de uma pessoa da equipe. Usa a service role (o Auth exige), por isso a
 * permissão e o perfil permitido são conferidos antes, com a sessão de quem está criando.
 */
export async function createStaffAction(_prev: NewStaffState, formData: FormData): Promise<NewStaffState> {
  await requireStaff("staff.manage");
  const values = textValues(formData);
  const parsed = newStaffSchema.extend({ role: roleSchema }).safeParse(values);
  if (!parsed.success) return { fields: fieldErrors(parsed.error), values };
  const { full_name, email, phone, role } = parsed.data;

  const supabase = await createClient();
  const { data: allowed, error: roleError } = await supabase.rpc("can_assign_role", { p_role: role });
  if (roleError) return { error: dbErrorMessage(roleError), values };
  if (!allowed) return { fields: { role: "Você não pode atribuir este perfil" }, values };

  let admin;
  try {
    admin = createAdminClient();
  } catch {
    return { error: "Falta configurar SUPABASE_SERVICE_ROLE_KEY no servidor para criar acessos.", values };
  }

  const password = `${randomBytes(12).toString("base64url")}9a`;
  const { data, error } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    app_metadata: { staff_role: role },
    user_metadata: { full_name, phone },
  });
  if (error) {
    if (error.code === "email_exists") return { fields: { email: "Este e-mail já tem um acesso" }, values };
    console.error("[equipe] createUser", error.code, error.message);
    return { error: "Não foi possível criar o acesso. Tente novamente.", values };
  }

  await supabase.rpc("log_action", {
    p_action: "staff.create", p_entity: "profiles", p_entity_id: data.user.id, p_metadata: { role },
  });
  revalidatePath("/admin", "layout");
  return { ok: true, created: { name: full_name, email, password } };
}

/** Dados, perfil e situação. As travas contra escalada estão em profiles_guard, no banco. */
export async function updateStaffAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireStaff("staff.manage");
  const values = textValues(formData);
  const parsed = staffSchema
    .extend({ id: z.string().uuid(), role: roleSchema.optional(), status: z.enum(["active", "inactive"]).optional() })
    .safeParse(values);
  if (!parsed.success) return { fields: fieldErrors(parsed.error), values };
  const { id, full_name, phone, role, status } = parsed.data;

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("profiles")
    .update({
      full_name, phone,
      ...(role && { staff_role: role }),
      ...(status && { is_active: status === "active" }),
    })
    .eq("id", id).eq("kind", "staff").select("id");
  if (error) return { error: dbErrorMessage(error), values };
  if (!data.length) return { error: "Pessoa não encontrada.", values };
  revalidatePath("/admin", "layout");
  return { ok: true, message: "Alterações salvas." };
}

/** Exceções individuais: "allow" concede, "deny" retira, "default" volta ao padrão do perfil. */
export async function savePermissionsAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireStaff("staff.manage");
  const userId = z.string().uuid().safeParse(formData.get("user_id"));
  if (!userId.success) return { error: "Pessoa inválida." };

  const supabase = await createClient();
  const { data: current, error: readError } = await supabase
    .from("user_permissions").select("permission_code, granted").eq("user_id", userId.data);
  if (readError) return { error: dbErrorMessage(readError) };
  const before = new Map(current.map((c) => [c.permission_code, c.granted]));

  const upserts: { user_id: string; permission_code: string; granted: boolean }[] = [];
  const removals: string[] = [];
  for (const code of PERMISSIONS) {
    const choice = formData.get(`perm:${code}`);
    if (choice === "default" && before.has(code)) removals.push(code);
    if ((choice === "allow" || choice === "deny") && before.get(code) !== (choice === "allow")) {
      upserts.push({ user_id: userId.data, permission_code: code, granted: choice === "allow" });
    }
  }
  if (!upserts.length && !removals.length) return { ok: true, message: "Nada foi alterado." };

  if (upserts.length) {
    const { error } = await supabase.from("user_permissions").upsert(upserts);
    if (error) return { error: dbErrorMessage(error) };
  }
  if (removals.length) {
    const { error } = await supabase.from("user_permissions").delete().eq("user_id", userId.data).in("permission_code", removals);
    if (error) return { error: dbErrorMessage(error) };
  }
  revalidatePath("/admin", "layout");
  return { ok: true, message: "Permissões atualizadas. Já estão valendo." };
}
