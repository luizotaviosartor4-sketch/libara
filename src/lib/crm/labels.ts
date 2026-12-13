/** Rótulos em português dos valores fixos do CRM (espelham os enums do banco). */

export const COMPANY_KIND = { retailer: "Lojista", supplier: "Fornecedor", both: "Lojista e fornecedor" } as const;
export const RELATIONSHIP = {
  prospect: "Prospect",
  contacted: "Contatado",
  qualified: "Qualificado",
  active: "Ativo",
  inactive: "Inativo",
  lost: "Perdido",
} as const;
export const COMPANY_SIZE = { mei: "MEI", micro: "Microempresa", small: "Pequena", medium: "Média", large: "Grande" } as const;
export const CONDITION = { new: "Novo", used: "Usado", refurbished: "Recondicionado", open_box: "Caixa aberta", other: "Outro" } as const;
export const OFFER_STATUS = { available: "Disponível", reserved: "Reservada", sold: "Vendida", withdrawn: "Retirada" } as const;
export const DEMAND_STATUS = { open: "Em aberto", negotiating: "Em negociação", fulfilled: "Atendida", cancelled: "Cancelada" } as const;
export const MATCH_STATUS = { suggested: "Sugerida", validating: "Em validação", approved: "Virou negócio", discarded: "Descartada" } as const;
export const DEAL_STAGE = {
  prospecting: "Prospecção",
  qualification: "Qualificação",
  proposal: "Proposta",
  negotiation: "Negociação",
  won: "Ganho",
  lost: "Perdido",
} as const;
export const OPEN_STAGES = ["prospecting", "qualification", "proposal", "negotiation"] as const;
export const COMMISSION_STATUS = { pending: "Pendente", approved: "Aprovada", paid: "Paga", cancelled: "Cancelada" } as const;
export const COMMISSION_BASE = { value: "Sobre o valor do negócio", margin: "Sobre a margem" } as const;
export const TASK_STATUS = { todo: "A fazer", doing: "Fazendo", done: "Concluída", cancelled: "Cancelada" } as const;
export const PRIORITY = { low: "Baixa", medium: "Média", high: "Alta", urgent: "Urgente" } as const;
export const AREA = { strategy: "Estratégia", operations: "Operações", commercial: "Comercial", other: "Outra" } as const;
export const ACTIVITY_TYPE = {
  call: "Ligação",
  whatsapp: "WhatsApp",
  email: "E-mail",
  visit: "Visita",
  meeting: "Reunião",
  note: "Anotação",
  stage_change: "Mudança de etapa",
} as const;
export const DIAG_CHANNEL = {
  visit: "Visita",
  call: "Ligação",
  whatsapp: "WhatsApp",
  video: "Videochamada",
  email: "E-mail",
  event: "Evento/feira",
  other: "Outro",
} as const;
export const PURCHASE_FREQUENCY = {
  weekly: "Semanal",
  biweekly: "Quinzenal",
  monthly: "Mensal",
  quarterly: "Trimestral",
  sporadic: "Esporádica",
} as const;
export const KPI_DIRECTION = { up: "Quanto maior, melhor", down: "Quanto menor, melhor" } as const;
export const SCALE_1_5 = { "1": "1 — muito baixa", "2": "2 — baixa", "3": "3 — média", "4": "4 — alta", "5": "5 — muito alta" } as const;

export const UF_LIST = [
  "AC", "AL", "AP", "AM", "BA", "CE", "DF", "ES", "GO", "MA", "MT", "MS", "MG", "PA", "PB",
  "PR", "PE", "PI", "RJ", "RN", "RS", "RO", "RR", "SC", "SP", "SE", "TO",
] as const;

export function label<T extends Record<string, string>>(map: T, key: string | null | undefined): string {
  if (!key) return "—";
  return (map as Record<string, string>)[key] ?? key;
}

export function companyName(c: { trade_name?: string | null; legal_name?: string | null } | null | undefined): string {
  if (!c) return "—";
  return c.trade_name || c.legal_name || "—";
}

export function stageTone(stage: string): "neutral" | "blue" | "green" | "amber" | "red" {
  if (stage === "won") return "green";
  if (stage === "lost") return "red";
  if (stage === "negotiation" || stage === "proposal") return "amber";
  return "blue";
}

export function scoreTone(score: number): "green" | "amber" | "neutral" {
  return score >= 75 ? "green" : score >= 55 ? "amber" : "neutral";
}

const num = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 3 });
export const formatNumber = (v: number | string | null | undefined) =>
  v === null || v === undefined || v === "" ? "—" : num.format(Number(v));
