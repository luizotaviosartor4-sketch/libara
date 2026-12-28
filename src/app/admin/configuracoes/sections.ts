import type { Permission } from "@/lib/auth/permissions";

export const SETTINGS_SECTIONS: { href: string; label: string; permission: Permission }[] = [
  { href: "/admin/configuracoes/empresa", label: "Empresa", permission: "settings.write" },
  { href: "/admin/configuracoes/segmentos", label: "Segmentos", permission: "segments.write" },
  { href: "/admin/configuracoes/categorias", label: "Categorias", permission: "products.write" },
  { href: "/admin/configuracoes/loja", label: "Loja", permission: "settings.write" },
  { href: "/admin/configuracoes/propostas", label: "Propostas", permission: "settings.write" },
  { href: "/admin/configuracoes/lotes", label: "Lotes", permission: "settings.write" },
  { href: "/admin/configuracoes/kpis", label: "KPIs", permission: "settings.write" },
  { href: "/admin/configuracoes/lembretes", label: "Lembretes", permission: "settings.write" },
  { href: "/admin/configuracoes/privacidade", label: "Privacidade", permission: "settings.write" },
  { href: "/admin/configuracoes/ia", label: "IA", permission: "settings.write" },
  { href: "/admin/configuracoes/integracoes", label: "Integrações", permission: "settings.write" },
];
