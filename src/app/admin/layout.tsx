import type { Metadata } from "next";
import { AdminShell } from "@/components/layout/admin-shell";
import { can, requireStaff } from "@/lib/auth/session";
import { STAFF_ROLE_LABEL, visibleNav } from "@/lib/auth/permissions";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = {
  title: { default: "LIBARA OS", template: "%s · LIBARA OS" },
  robots: { index: false, follow: false },
};

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const supabase = await createClient();
  const [session, { count }] = await Promise.all([
    requireStaff(),
    supabase.from("notifications").select("id", { count: "exact", head: true }).is("read_at", null),
  ]);

  const create = [
    ...(can(session, "crm.write") ? [{ id: "lead", label: "Novo lead", note: "Loja para prospectar", href: "/admin/aquisicao/novo" }] : []),
    ...(can(session, "sales.write") ? [
      { id: "proposal", label: "Nova proposta", note: "Preços e condições", href: "/admin/negociacoes/nova" },
      { id: "order", label: "Novo pedido", note: "Já reserva o estoque", href: "/admin/negociacoes/nova?pedido=1" },
    ] : []),
    ...(can(session, "products.write") ? [{ id: "product", label: "Novo produto", note: "Custo, preço e fotos", href: "/admin/produtos/novo" }] : []),
    ...(can(session, "suppliers.write") ? [{ id: "supplier", label: "Novo fornecedor", note: "Contato e prazos", href: "/admin/fornecedores/novo" }] : []),
  ];

  return (
    <AdminShell
      create={create}
      items={visibleNav(session.permissions)}
      user={{
        name: session.profile.full_name || session.email,
        role: session.profile.staff_role ? STAFF_ROLE_LABEL[session.profile.staff_role] : "",
      }}
      unread={count ?? 0}
    >
      {children}
    </AdminShell>
  );
}
