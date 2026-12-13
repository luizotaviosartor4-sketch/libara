import { CrmNav } from "@/components/crm/crm-nav";
import { requireStaff } from "@/lib/auth/session";
import type { Permission } from "@/lib/auth/permissions";

const ITEMS: { href: string; label: string; permission: Permission }[] = [
  { href: "/admin/crm", label: "Painel", permission: "crm.read" },
  { href: "/admin/crm/empresas", label: "Lojistas e fornecedores", permission: "crm.read" },
  { href: "/admin/crm/mercadorias", label: "Mercadorias", permission: "crm.read" },
  { href: "/admin/crm/procurados", label: "Procurados", permission: "crm.read" },
  { href: "/admin/crm/oportunidades", label: "Oportunidades", permission: "crm.read" },
  { href: "/admin/crm/pipeline", label: "Pipeline", permission: "crm.read" },
  { href: "/admin/crm/atividades", label: "Atividades", permission: "crm.read" },
  { href: "/admin/crm/tarefas", label: "Tarefas", permission: "crm.read" },
  { href: "/admin/crm/equipe", label: "Sócios e indicadores", permission: "crm.read" },
  { href: "/admin/crm/representantes", label: "Representantes", permission: "crm.read" },
  { href: "/admin/crm/mercado", label: "Mercado", permission: "crm.read" },
  { href: "/admin/crm/relatorios", label: "Relatórios", permission: "crm.read" },
  { href: "/admin/crm/assistente", label: "Assistente IA", permission: "ai.use" },
  { href: "/admin/crm/configuracoes", label: "Configurações", permission: "crm.admin" },
];

export default async function CrmLayout({ children }: { children: React.ReactNode }) {
  const session = await requireStaff("crm.read");
  const items = ITEMS.filter((i) => session.permissions.includes(i.permission)).map(({ href, label }) => ({ href, label }));
  return (
    <div className="space-y-6">
      <CrmNav items={items} />
      {children}
    </div>
  );
}
