/**
 * Catálogo de permissões e módulos — espelha a tabela public.permissions.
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
  "sales.write",
  "crm.manage_goals",
  "crm.export",
  "suppliers.read",
  "suppliers.write",
  "lots.read",
  "lots.write",
  "lots.approve",
  "segments.write",
  "tasks.manage",
  "reports.view",
  "reports.finance",
  "ai.use",
  "settings.write",
  "staff.manage",
  "audit.read",
] as const;

export type Permission = (typeof PERMISSIONS)[number];

export const STAFF_ROLES = ["ceo", "coo", "cco", "manager", "sales", "sdr", "closer", "inventory", "finance", "admin"] as const;
export type StaffRole = (typeof STAFF_ROLES)[number];

export const STAFF_ROLE_LABEL: Record<StaffRole, string> = {
  ceo: "CEO",
  coo: "COO",
  cco: "CCO",
  manager: "Gestor",
  sales: "Comercial",
  sdr: "SDR",
  closer: "Closer",
  inventory: "Estoque",
  finance: "Financeiro",
  admin: "Administrador técnico",
};

export const STAFF_ROLE_DESCRIPTION: Record<StaffRole, string> = {
  ceo: "Estratégia, gestão geral e indicadores. Acesso total.",
  coo: "Operação, processos e eficiência.",
  cco: "Aquisição, comercial, distribuição e crescimento.",
  manager: "Acesso amplo, sem configurações, equipe e auditoria.",
  sales: "Funil inteiro: prospecção, clientes e vendas.",
  sdr: "Encontra e qualifica lojas, e passa as prontas para o closer.",
  closer: "Recebe as lojas do SDR, negocia, envia proposta e fecha a venda.",
  inventory: "Produtos, estoque e separação de pedidos.",
  finance: "Contas, recebimentos e relatórios financeiros.",
  admin: "Manutenção do sistema. Acesso total.",
};

/** Perfis com acesso total (espelha is_full_access_role no banco). */
export const isFullAccessRole = (role: StaffRole | null | undefined) => role === "ceo" || role === "admin";

export type NavItem = {
  href: string;
  label: string;
  icon: string; // nome do ícone lucide
  group: string;
  /** Uma permissão, ou qualquer uma da lista. Ausente = toda a equipe. */
  permission?: Permission | readonly Permission[];
  /** Fase em que o módulo é entregue. Antes disso aparece no menu, sem link e identificado. */
  phase: number;
};

/** Fase atual concluída. Ao entregar uma fase, aumente este número. */
export const CURRENT_PHASE = 6;

export const SETTINGS_PERMISSIONS = ["settings.write", "segments.write", "products.write"] as const;

export const ADMIN_NAV: NavItem[] = [
  // Sem grupo: o que se usa todo dia, sempre à vista. Os grupos abrem e fecham.
  { href: "/admin", label: "Início", icon: "LayoutDashboard", group: "", permission: "dashboard.view", phase: 1 },
  { href: "/admin/aquisicao", label: "Leads", icon: "Target", group: "", permission: "crm.read", phase: 2 },
  { href: "/admin/whatsapp", label: "WhatsApp", icon: "MessageCircle", group: "", permission: "crm.read", phase: 6 },
  { href: "/admin/funil", label: "Funil", icon: "Filter", group: "", permission: "crm.read", phase: 2 },
  { href: "/admin/clientes", label: "Clientes", icon: "Building2", group: "", permission: "customers.read", phase: 1 },
  { href: "/admin/negociacoes", label: "Negociações", icon: "Handshake", group: "", permission: "sales.write", phase: 3 },
  { href: "/admin/pedidos", label: "Pedidos e vendas", icon: "ShoppingCart", group: "", permission: "orders.read", phase: 4 },
  { href: "/admin/captacao", label: "Captação de fornecedores", icon: "PackageSearch", group: "Fornecedores e mercadorias", permission: "crm.read", phase: 6 },
  { href: "/admin/fornecedores", label: "Fornecedores", icon: "Factory", group: "Fornecedores e mercadorias", permission: "suppliers.read", phase: 3 },
  { href: "/admin/lotes", label: "Lotes e calculadora", icon: "Boxes", group: "Fornecedores e mercadorias", permission: "lots.read", phase: 6 },
  { href: "/admin/produtos", label: "Produtos e categorias", icon: "Package", group: "Fornecedores e mercadorias", permission: "products.read", phase: 3 },
  { href: "/admin/estoque", label: "Estoque", icon: "Warehouse", group: "Fornecedores e mercadorias", permission: "inventory.read", phase: 3 },
  { href: "/admin/distribuicao", label: "Distribuição", icon: "Truck", group: "Fornecedores e mercadorias", permission: "orders.read", phase: 4 },
  { href: "/admin/relatorios", label: "Relatórios", icon: "FileBarChart", group: "Resultados", permission: "reports.view", phase: 6 },
  { href: "/admin/kpis", label: "KPIs e auditoria", icon: "Gauge", group: "Resultados", permission: "reports.view", phase: 6 },
  { href: "/admin/inteligencia", label: "Inteligência comercial", icon: "TrendingUp", group: "Resultados", permission: "reports.view", phase: 5 },
  { href: "/admin/ia", label: "Inteligência artificial", icon: "Sparkles", group: "Resultados", permission: "ai.use", phase: 5 },
  { href: "/admin/campanhas", label: "Campanhas", icon: "Megaphone", group: "Resultados", permission: "crm.manage_goals", phase: 6 },
  { href: "/admin/equipe", label: "Equipe e tarefas", icon: "Users", group: "Equipe e ajustes", phase: 1 },
  { href: "/admin/configuracoes", label: "Configurações", icon: "Settings", group: "Equipe e ajustes", permission: SETTINGS_PERMISSIONS, phase: 1 },
];

export function hasAny(owned: readonly string[], required?: Permission | readonly Permission[]): boolean {
  if (!required) return true;
  return typeof required === "string" ? owned.includes(required) : required.some((p) => owned.includes(p));
}

export type VisibleNavItem = Pick<NavItem, "href" | "label" | "icon" | "group" | "phase"> & { available: boolean };

/** Módulos que a pessoa pode acessar. Os de fases futuras vêm com available=false. */
export function visibleNav(permissions: readonly string[], phase = CURRENT_PHASE): VisibleNavItem[] {
  return ADMIN_NAV.filter((item) => hasAny(permissions, item.permission)).map(
    ({ href, label, icon, group, phase: itemPhase }) => ({
      href, label, icon, group, phase: itemPhase, available: itemPhase <= phase,
    }),
  );
}

/** Garante que o redirecionamento pós-login seja um caminho interno (evita open redirect). */
export function safeNextPath(next: string | null | undefined, fallback: string): string {
  // Navegadores ignoram tab/quebra de linha em URLs: "/\t/evil.com" viraria "//evil.com".
  if (!next || /[\u0000-\u001f\\]/.test(next) || !next.startsWith("/") || next.startsWith("//")) return fallback;
  return next;
}

export type UserKind = "staff" | "customer" | "supplier";
/** A área de cada um: painel da equipe, conta do lojista e lotes do fornecedor. */
export const HOME: Record<UserKind, string> = { staff: "/admin", customer: "/conta", supplier: "/fornecedor" };
/** Tipo do login pelo app_metadata, que só a service role escreve. Serve para escolher a tela; quem libera é o banco. */
export const kindOf = (meta: Record<string, unknown> | null | undefined): UserKind =>
  meta?.staff_role ? "staff" : meta?.invite_supplier_id ? "supplier" : "customer";
