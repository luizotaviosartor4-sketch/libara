/**
 * Catálogo de permissões — espelha a tabela public.permissions.
 * A checagem definitiva acontece no banco (has_permission / RLS); aqui serve para
 * montar menus e esconder ações que o usuário não pode executar.
 */
export const PERMISSIONS = [
  "dashboard.view",
  "products.read",
  "products.write",
  "inventory.read",
  "inventory.write",
  "customers.read",
  "customers.write",
  "customers.approve",
  "pricing.write",
  "orders.read",
  "orders.write",
  "finance.read",
  "finance.write",
  "crm.read",
  "crm.write",
  "crm.manage_goals",
  "crm.commissions",
  "crm.export",
  "crm.admin",
  "suppliers.read",
  "suppliers.write",
  "reports.view",
  "reports.finance",
  "ai.use",
  "settings.write",
  "staff.manage",
  "audit.read",
] as const;

export type Permission = (typeof PERMISSIONS)[number];

export type StaffRole = "admin" | "manager" | "sales" | "inventory" | "finance";

export const STAFF_ROLE_LABEL: Record<StaffRole, string> = {
  admin: "Administrador",
  manager: "Gestor",
  sales: "Comercial",
  inventory: "Estoque",
  finance: "Financeiro",
};

export type NavItem = {
  href: string;
  label: string;
  icon: string; // nome do ícone lucide
  permission: Permission;
  /** Etapa em que o módulo é entregue. Só aparece no menu quando existe de verdade. */
  stage: number;
};

/** Etapa atual concluída — módulos de etapas futuras não aparecem no menu. */
export const CURRENT_STAGE = 1;

export const ADMIN_NAV: NavItem[] = [
  { href: "/admin", label: "Visão geral", icon: "LayoutDashboard", permission: "dashboard.view", stage: 1 },
  { href: "/admin/clientes", label: "Clientes", icon: "Building2", permission: "customers.read", stage: 1 },
  { href: "/admin/produtos", label: "Produtos", icon: "Package", permission: "products.read", stage: 2 },
  { href: "/admin/pedidos", label: "Pedidos", icon: "ShoppingCart", permission: "orders.read", stage: 3 },
  { href: "/admin/estoque", label: "Estoque", icon: "Warehouse", permission: "inventory.read", stage: 4 },
  { href: "/admin/precos", label: "Preços e condições", icon: "BadgePercent", permission: "pricing.write", stage: 2 },
  { href: "/admin/financeiro", label: "Financeiro", icon: "Landmark", permission: "finance.read", stage: 5 },
  { href: "/admin/crm", label: "CRM", icon: "Handshake", permission: "crm.read", stage: 1 },
  { href: "/admin/fornecedores", label: "Fornecedores", icon: "Truck", permission: "suppliers.read", stage: 5 },
  { href: "/admin/relatorios", label: "Relatórios", icon: "FileBarChart", permission: "reports.view", stage: 6 },
  { href: "/admin/equipe", label: "Equipe e permissões", icon: "Users", permission: "staff.manage", stage: 6 },
  { href: "/admin/ia", label: "Assistente IA", icon: "Sparkles", permission: "ai.use", stage: 7 },
  { href: "/admin/configuracoes", label: "Configurações", icon: "Settings", permission: "settings.write", stage: 6 },
];

export function visibleNav(permissions: readonly string[], stage = CURRENT_STAGE): NavItem[] {
  return ADMIN_NAV.filter((item) => item.stage <= stage && permissions.includes(item.permission));
}

/** Garante que o redirecionamento pós-login seja um caminho interno (evita open redirect). */
export function safeNextPath(next: string | null | undefined, fallback: string): string {
  if (!next || !next.startsWith("/") || next.startsWith("//") || next.startsWith("/\\")) return fallback;
  return next;
}
