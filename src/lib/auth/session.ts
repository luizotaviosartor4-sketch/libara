import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { hasAny, type Permission, type StaffRole } from "./permissions";

export type CustomerStatus = "pending" | "approved" | "blocked" | "rejected";

export type Session = {
  userId: string;
  email: string;
  profile: {
    id: string;
    kind: "staff" | "customer";
    staff_role: StaffRole | null;
    full_name: string;
    is_active: boolean;
  };
  permissions: Permission[];
  customer: {
    id: string;
    legal_name: string;
    trade_name: string | null;
    status: CustomerStatus;
    status_reason: string | null;
    tier: { code: string; name: string } | null;
  } | null;
};

/**
 * Sessão do usuário atual (memoizada por requisição).
 * getClaims() confere a assinatura do token; nunca confiar apenas no cookie. O que muda com o
 * tempo (perfil, acesso desativado, permissões) vem sempre do banco.
 */
export const getSession = cache(async (): Promise<Session | null> => {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  const user = auth?.claims;
  if (!user) return null;

  // Juntas, e não uma depois da outra: esta espera acontece em todas as telas.
  const [{ data: profile }, { data: granted }] = await Promise.all([
    supabase.from("profiles").select("id, kind, staff_role, full_name, is_active").eq("id", user.sub).single(),
    supabase.rpc("my_permissions"),
  ]);
  // Login sem perfil: não mandar para /entrar (o middleware devolveria para cá, em laço).
  if (!profile) redirect("/acesso-suspenso");

  const permissions = (profile.kind === "staff" ? granted ?? [] : []) as Permission[];
  let customer: Session["customer"] = null;

  if (profile.kind !== "staff") {
    const { data } = await supabase
      .from("customers")
      .select("id, legal_name, trade_name, status, status_reason, tier:customer_tiers(code, name)")
      .maybeSingle();
    customer = (data as unknown as Session["customer"]) ?? null;
  }

  return { userId: user.sub, email: user.email ?? "", profile, permissions, customer };
});

/** Exige funcionário ativo; opcionalmente uma permissão (ou qualquer uma de uma lista). */
export async function requireStaff(permission?: Permission | readonly Permission[]): Promise<Session> {
  const session = await getSession();
  if (!session) redirect("/entrar?next=/admin");
  if (session.profile.kind !== "staff") redirect("/conta");
  if (!session.profile.is_active) redirect("/acesso-suspenso");
  if (!hasAny(session.permissions, permission)) redirect("/admin/sem-permissao");
  return session;
}

/** Exige cliente logado. Com approved=true, exige cadastro aprovado. */
export async function requireCustomer(opts: { approved?: boolean } = {}): Promise<Session> {
  const session = await getSession();
  if (!session) redirect("/entrar?next=/conta");
  if (session.profile.kind === "staff") redirect("/admin");
  if (!session.customer) redirect("/acesso-suspenso");
  if (opts.approved && session.customer.status !== "approved") redirect("/conta");
  return session;
}

export function can(session: Session | null, permission: Permission): boolean {
  return Boolean(session?.permissions.includes(permission));
}
