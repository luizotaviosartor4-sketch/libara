"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { env } from "@/lib/env";
import { HOME, kindOf, safeNextPath } from "@/lib/auth/permissions";
import {
  fieldErrors,
  formDataToObject,
  loginSchema,
  newPasswordSchema,
  resetRequestSchema,
  validateSignup,
} from "@/lib/validation/schemas";

export type FormState = {
  error?: string;
  success?: string;
  fields?: Record<string, string>;
  values?: Record<string, unknown>;
};

/* -------------------------------------------------------------------------- */
/* Login                                                                       */
/* -------------------------------------------------------------------------- */
export async function signInAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = loginSchema.safeParse(formDataToObject(formData));
  const values = { email: String(formData.get("email") ?? "") };
  if (!parsed.success) return { fields: fieldErrors(parsed.error), values };

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithPassword({
    email: parsed.data.email,
    password: parsed.data.password,
  });

  if (error) {
    if (error.code === "email_not_confirmed") {
      return { error: "Confirme seu e-mail pelo link que enviamos antes de entrar.", values };
    }
    if (error.code !== "invalid_credentials") {
      console.error("[auth] login", error.code ?? error.name, error.message);
      return { error: "Não foi possível entrar agora. Aguarde um instante e tente novamente.", values };
    }
    // Mensagem genérica: não revela se o e-mail existe.
    return { error: "E-mail ou senha incorretos.", values };
  }

  const kind = kindOf(data.user.app_metadata), isStaff = kind === "staff";
  if (isStaff) {
    const { data: profile } = await supabase.from("profiles").select("is_active").eq("id", data.user.id).single();
    if (!profile?.is_active) {
      await supabase.auth.signOut();
      return { error: "Seu acesso está desativado. Fale com o administrador." };
    }
    await supabase.rpc("log_action", { p_action: "staff.login", p_entity: "profiles", p_entity_id: data.user.id });
  }

  const home = kind === "customer" && (await supabase.rpc("store_is_open")).data ? "/loja" : HOME[kind];
  redirect(safeNextPath(parsed.data.next, home));
}

/* -------------------------------------------------------------------------- */
/* Cadastro empresarial                                                        */
/* -------------------------------------------------------------------------- */
export async function signUpAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const raw = formDataToObject(formData);
  const { password: _p, password_confirm: _c, ...values } = raw;
  const result = validateSignup(raw);
  if (!result.ok) {
    return { error: "Revise os campos destacados.", fields: result.errors, values };
  }
  const d = result.data;

  // Documento duplicado: checagem prévia para dar uma mensagem clara
  // (o banco também impede, mas o erro do Auth seria genérico).
  try {
    const admin = createAdminClient();
    const { count } = await admin.from("customers").select("id", { count: "exact", head: true }).eq("document", d.document);
    if (count) {
      return {
        error: "Este CPF/CNPJ já possui cadastro. Para incluir outro comprador na empresa, fale com a equipe LIBARA.",
        values,
      };
    }
  } catch {
    // Sem service role configurada: segue, e o banco barra duplicidades.
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.signUp({
    email: d.email,
    password: d.password,
    options: {
      emailRedirectTo: `${env.siteUrl}/auth/callback?next=/conta`,
      // Lido pelo trigger public.handle_new_user, que cria perfil + cliente pendente + endereço.
      data: {
        customer_type: d.customer_type,
        person_type: d.person_type,
        document: d.document,
        legal_name: d.legal_name,
        trade_name: d.trade_name || null,
        state_registration: d.state_registration || null,
        contact_name: d.contact_name,
        phone: d.phone,
        business_segment: d.business_segment || null,
        address: { ...d.address, complement: d.address.complement || null },
      },
    },
  });

  if (error) {
    if (error.code === "user_already_exists" || /already registered/i.test(error.message)) {
      return { error: "Este e-mail já está cadastrado. Use “Esqueci minha senha” se precisar.", values };
    }
    if (error.code === "weak_password") return { error: "Senha muito fraca. Escolha outra.", values };
    if (error.code === "over_email_send_rate_limit") {
      return { error: "Muitas tentativas. Aguarde alguns minutos e tente novamente.", values };
    }
    return { error: "Não foi possível concluir o cadastro. Verifique os dados e tente novamente.", values };
  }

  redirect("/cadastro/enviado");
}

/* -------------------------------------------------------------------------- */
/* Recuperação de senha                                                        */
/* -------------------------------------------------------------------------- */
export async function requestPasswordResetAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = resetRequestSchema.safeParse(formDataToObject(formData));
  if (!parsed.success) return { fields: fieldErrors(parsed.error) };

  const supabase = await createClient();
  await supabase.auth.resetPasswordForEmail(parsed.data.email, {
    redirectTo: `${env.siteUrl}/auth/callback?next=/redefinir-senha`,
  });
  // Mesma resposta sempre: não revela se o e-mail existe.
  return { success: "Se o e-mail estiver cadastrado, você receberá um link para criar uma nova senha." };
}

export async function updatePasswordAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = newPasswordSchema.safeParse(formDataToObject(formData));
  if (!parsed.success) return { fields: fieldErrors(parsed.error) };

  const supabase = await createClient();
  const { error } = await supabase.auth.updateUser({ password: parsed.data.password });
  if (error) return { error: "O link expirou ou é inválido. Solicite um novo." };
  return { success: "Senha alterada com sucesso." };
}

/* -------------------------------------------------------------------------- */
/* Sair                                                                        */
/* -------------------------------------------------------------------------- */
export async function signOutAction() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/entrar");
}
