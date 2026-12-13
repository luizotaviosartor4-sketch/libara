/**
 * Definição dos cadastros do CRM: campos, rótulos, validação e permissões.
 * Um único formulário genérico e uma única ação de servidor usam estas definições,
 * então cada regra de campo existe em um só lugar (o banco ainda revalida tudo).
 */
import type { Permission } from "@/lib/auth/permissions";
import {
  AREA, COMMISSION_BASE, COMPANY_KIND, COMPANY_SIZE, CONDITION, DEAL_STAGE, DEMAND_STATUS, DIAG_CHANNEL,
  KPI_DIRECTION, OFFER_STATUS, PRIORITY, PURCHASE_FREQUENCY, RELATIONSHIP, SCALE_1_5, TASK_STATUS, ACTIVITY_TYPE,
} from "./labels";

export type RefSource = "companies" | "retailers" | "suppliers" | "team" | "representatives" | "kpis" | "deals" | "contacts";

export type FieldDef = {
  name: string;
  label: string;
  type:
    | "text" | "textarea" | "email" | "phone" | "url" | "document" | "cep" | "uf"
    | "int" | "decimal" | "money" | "percent" | "date" | "datetime"
    | "select" | "bool" | "list" | "ref";
  required?: boolean;
  options?: Record<string, string>;
  ref?: RefSource;
  hint?: string;
  placeholder?: string;
  max?: number;
  min?: number;
  /** Largura no grid de 6 colunas (padrão 3). */
  span?: 2 | 3 | 6;
  /** Campo só aparece/é aceito na criação (ex.: empresa dona de uma mercadoria). */
  createOnly?: boolean;
  section?: string;
};

export type EntityDef = {
  key: EntityKey;
  table: string;
  singular: string;
  plural: string;
  writePermission: Permission;
  deletePermission: Permission;
  fields: FieldDef[];
  /** Para onde voltar depois de salvar/cancelar. Recebe a linha salva. */
  backTo: (row: Record<string, unknown>) => string;
  /** Valores fixos aplicados na criação quando vierem na URL (ex.: ?company_id=). */
  prefill?: string[];
};

export type EntityKey =
  | "empresa" | "contato" | "diagnostico" | "mercadoria" | "procurado" | "negocio" | "atividade"
  | "representante" | "socio" | "tarefa" | "indicador" | "medicao";

const companyBack = (r: Record<string, unknown>) => (r.company_id ? `/admin/crm/empresas/${r.company_id}` : "/admin/crm/empresas");

export const ENTITIES: Record<EntityKey, EntityDef> = {
  empresa: {
    key: "empresa",
    table: "crm_companies",
    singular: "empresa",
    plural: "Lojistas e fornecedores",
    writePermission: "crm.write",
    deletePermission: "crm.admin",
    backTo: (r) => (r.id ? `/admin/crm/empresas/${r.id}` : "/admin/crm/empresas"),
    prefill: ["kind"],
    fields: [
      { name: "kind", label: "Tipo", type: "select", options: COMPANY_KIND, required: true, span: 2, section: "Identificação" },
      { name: "legal_name", label: "Razão social ou nome", type: "text", required: true, max: 160, span: 2 },
      { name: "trade_name", label: "Nome fantasia", type: "text", max: 120, span: 2 },
      { name: "document", label: "CNPJ ou CPF", type: "document", span: 2, hint: "Validado pelos dígitos verificadores." },
      { name: "segment", label: "Segmento", type: "text", max: 80, span: 2, placeholder: "Ex.: utilidades domésticas" },
      { name: "size", label: "Porte", type: "select", options: COMPANY_SIZE, span: 2 },
      { name: "categories", label: "Categorias que vende ou compra", type: "list", span: 6, hint: "Separe por vírgula. Ex.: eletroportáteis, cozinha" },
      { name: "sales_channels", label: "Canais de venda", type: "list", span: 3, placeholder: "loja física, e-commerce, marketplace" },
      { name: "relationship", label: "Relacionamento", type: "select", options: RELATIONSHIP, required: true, span: 3 },
      { name: "phone", label: "Telefone", type: "phone", span: 2, section: "Contato e localização" },
      { name: "email", label: "E-mail", type: "email", span: 2 },
      { name: "website", label: "Site", type: "url", span: 2 },
      { name: "instagram", label: "Instagram", type: "text", max: 80, span: 2, placeholder: "@perfil" },
      { name: "zip_code", label: "CEP", type: "cep", span: 2 },
      { name: "address", label: "Endereço", type: "text", max: 200, span: 2 },
      { name: "city", label: "Cidade", type: "text", max: 80, span: 3 },
      { name: "state", label: "UF", type: "uf", span: 3 },
      { name: "owner_id", label: "Responsável (sócio/equipe)", type: "ref", ref: "team", span: 2, section: "Gestão comercial" },
      { name: "representative_id", label: "Representante", type: "ref", ref: "representatives", span: 2 },
      { name: "source", label: "Origem", type: "text", max: 80, span: 2, placeholder: "indicação, feira, prospecção..." },
      { name: "tags", label: "Etiquetas", type: "list", span: 6 },
      { name: "notes", label: "Observações", type: "textarea", max: 4000, span: 6 },
    ],
  },
  contato: {
    key: "contato",
    table: "crm_contacts",
    singular: "contato",
    plural: "Contatos",
    writePermission: "crm.write",
    deletePermission: "crm.write",
    backTo: companyBack,
    prefill: ["company_id"],
    fields: [
      { name: "company_id", label: "Empresa", type: "ref", ref: "companies", required: true, createOnly: true, span: 6 },
      { name: "name", label: "Nome", type: "text", required: true, max: 120 },
      { name: "role", label: "Cargo", type: "text", max: 80 },
      { name: "email", label: "E-mail", type: "email", span: 2 },
      { name: "phone", label: "Telefone", type: "phone", span: 2 },
      { name: "whatsapp", label: "WhatsApp", type: "phone", span: 2 },
      { name: "is_primary", label: "Contato principal", type: "bool", span: 6 },
      { name: "notes", label: "Observações", type: "textarea", max: 2000, span: 6 },
    ],
  },
  diagnostico: {
    key: "diagnostico",
    table: "crm_diagnostics",
    singular: "diagnóstico",
    plural: "Diagnósticos",
    writePermission: "crm.write",
    deletePermission: "crm.admin",
    backTo: companyBack,
    prefill: ["company_id"],
    fields: [
      { name: "company_id", label: "Lojista", type: "ref", ref: "retailers", required: true, createOnly: true, span: 6 },
      { name: "performed_at", label: "Data", type: "date", required: true, span: 2, section: "Conversa" },
      { name: "performed_by", label: "Quem fez", type: "ref", ref: "team", span: 2 },
      { name: "channel", label: "Canal", type: "select", options: DIAG_CHANNEL, span: 2 },
      { name: "decision_maker", label: "Quem decide a compra", type: "text", max: 120, span: 3 },
      { name: "main_challenges", label: "Principais dificuldades", type: "textarea", max: 4000, span: 6 },
      { name: "categories_of_interest", label: "Categorias de interesse", type: "list", span: 6, section: "Compras", hint: "Separe por vírgula. Usado pela inteligência de mercado." },
      { name: "current_suppliers", label: "Fornecedores atuais", type: "textarea", max: 2000, span: 6 },
      { name: "purchase_frequency", label: "Frequência de compra", type: "select", options: PURCHASE_FREQUENCY, span: 2 },
      { name: "avg_ticket", label: "Ticket médio por compra (R$)", type: "money", span: 2 },
      { name: "monthly_purchase_volume", label: "Volume mensal de compras (R$)", type: "money", span: 2 },
      { name: "payment_preference", label: "Pagamento preferido", type: "text", max: 120, span: 3 },
      { name: "delivery_needs", label: "Necessidades de entrega", type: "text", max: 200, span: 3 },
      { name: "has_stagnant_stock", label: "Tem estoque parado", type: "bool", span: 6, section: "Estoque e metas" },
      { name: "stagnant_stock_notes", label: "O que está parado", type: "textarea", max: 2000, span: 6 },
      { name: "growth_goals", label: "Metas de crescimento", type: "textarea", max: 2000, span: 6 },
      { name: "urgency", label: "Urgência", type: "select", options: SCALE_1_5, span: 3, section: "Avaliação" },
      { name: "interest_level", label: "Interesse", type: "select", options: SCALE_1_5, span: 3 },
      { name: "next_steps", label: "Próximos passos", type: "textarea", max: 2000, span: 6 },
    ],
  },
  mercadoria: {
    key: "mercadoria",
    table: "crm_offers",
    singular: "mercadoria",
    plural: "Mercadorias",
    writePermission: "crm.write",
    deletePermission: "crm.admin",
    backTo: () => "/admin/crm/mercadorias",
    prefill: ["company_id", "is_stagnant"],
    fields: [
      { name: "company_id", label: "Quem tem a mercadoria", type: "ref", ref: "companies", required: true, createOnly: true, span: 6 },
      { name: "title", label: "Produto", type: "text", required: true, max: 160, span: 3, section: "Produto" },
      { name: "category", label: "Categoria", type: "text", required: true, max: 80, span: 3, hint: "Use o mesmo nome de categoria dos procurados para cruzar melhor." },
      { name: "brand", label: "Marca", type: "text", max: 80, span: 2 },
      { name: "model", label: "Modelo", type: "text", max: 80, span: 2 },
      { name: "condition", label: "Condição", type: "select", options: CONDITION, required: true, span: 2 },
      { name: "description", label: "Descrição", type: "textarea", max: 4000, span: 6 },
      { name: "quantity", label: "Quantidade", type: "decimal", required: true, min: 0.001, span: 2, section: "Quantidade e preço" },
      { name: "unit", label: "Unidade", type: "text", max: 12, span: 2, placeholder: "un, cx, kg" },
      { name: "min_lot", label: "Lote mínimo", type: "decimal", span: 2 },
      { name: "unit_price", label: "Preço pedido por unidade (R$)", type: "money", span: 3 },
      { name: "cost_price", label: "Custo por unidade (R$)", type: "money", span: 3, hint: "Opcional. Usado para estimar margem." },
      { name: "is_stagnant", label: "Mercadoria parada", type: "bool", span: 2, section: "Situação" },
      { name: "stagnant_since", label: "Parada desde", type: "date", span: 2 },
      { name: "status", label: "Status", type: "select", options: OFFER_STATUS, required: true, span: 2 },
      { name: "stagnant_reason", label: "Por que está parada", type: "text", max: 300, span: 6 },
      { name: "city", label: "Cidade", type: "text", max: 80, span: 2, hint: "Vazio = usa a da empresa." },
      { name: "state", label: "UF", type: "uf", span: 2 },
      { name: "available_until", label: "Disponível até", type: "date", span: 2 },
      { name: "payment_terms", label: "Condições de pagamento", type: "text", max: 200, span: 3 },
      { name: "delivery_terms", label: "Condições de entrega", type: "text", max: 200, span: 3 },
      { name: "notes", label: "Observações", type: "textarea", max: 2000, span: 6 },
    ],
  },
  procurado: {
    key: "procurado",
    table: "crm_demands",
    singular: "produto procurado",
    plural: "Produtos procurados",
    writePermission: "crm.write",
    deletePermission: "crm.admin",
    backTo: () => "/admin/crm/procurados",
    prefill: ["company_id"],
    fields: [
      { name: "company_id", label: "Quem procura", type: "ref", ref: "companies", required: true, createOnly: true, span: 6 },
      { name: "title", label: "Produto procurado", type: "text", required: true, max: 160, span: 3, section: "Produto" },
      { name: "category", label: "Categoria", type: "text", required: true, max: 80, span: 3 },
      { name: "brand", label: "Marca preferida", type: "text", max: 80, span: 2 },
      { name: "specs", label: "Especificações", type: "textarea", max: 2000, span: 6 },
      { name: "quantity", label: "Quantidade", type: "decimal", required: true, min: 0.001, span: 2, section: "Quantidade e preço" },
      { name: "unit", label: "Unidade", type: "text", max: 12, span: 2 },
      { name: "needed_by", label: "Precisa até", type: "date", span: 2 },
      { name: "max_unit_price", label: "Preço máximo por unidade (R$)", type: "money", span: 3 },
      { name: "target_unit_price", label: "Preço ideal por unidade (R$)", type: "money", span: 3 },
      { name: "city", label: "Cidade de entrega", type: "text", max: 80, span: 2, hint: "Vazio = usa a da empresa.", section: "Entrega e condições" },
      { name: "state", label: "UF", type: "uf", span: 2 },
      { name: "status", label: "Status", type: "select", options: DEMAND_STATUS, required: true, span: 2 },
      { name: "payment_terms", label: "Condições de pagamento", type: "text", max: 200, span: 6 },
      { name: "notes", label: "Observações", type: "textarea", max: 2000, span: 6 },
    ],
  },
  negocio: {
    key: "negocio",
    table: "crm_deals",
    singular: "negócio",
    plural: "Negócios",
    writePermission: "crm.write",
    deletePermission: "crm.admin",
    backTo: (r) => (r.id ? `/admin/crm/pipeline/${r.id}` : "/admin/crm/pipeline"),
    prefill: ["buyer_company_id", "seller_company_id"],
    fields: [
      { name: "title", label: "Título", type: "text", required: true, max: 160, span: 6 },
      { name: "buyer_company_id", label: "Comprador", type: "ref", ref: "companies", span: 3 },
      { name: "seller_company_id", label: "Vendedor", type: "ref", ref: "companies", span: 3, hint: "Informe ao menos um dos dois." },
      { name: "stage", label: "Etapa", type: "select", options: DEAL_STAGE, required: true, span: 2 },
      { name: "value", label: "Valor (R$)", type: "money", span: 2 },
      { name: "expected_margin", label: "Margem esperada (R$)", type: "money", span: 2 },
      { name: "probability", label: "Probabilidade (%)", type: "percent", span: 2, hint: "Vazio = padrão da etapa." },
      { name: "expected_close_date", label: "Previsão de fechamento", type: "date", span: 2 },
      { name: "owner_id", label: "Responsável", type: "ref", ref: "team", span: 2 },
      { name: "representative_id", label: "Representante", type: "ref", ref: "representatives", span: 3 },
      { name: "commission_rate", label: "Comissão própria (%)", type: "percent", span: 3, hint: "Vazio = usa a do representante." },
      { name: "lost_reason", label: "Motivo da perda", type: "text", max: 300, span: 6, hint: "Obrigatório quando a etapa é Perdido." },
      { name: "notes", label: "Observações", type: "textarea", max: 4000, span: 6 },
    ],
  },
  atividade: {
    key: "atividade",
    table: "crm_activities",
    singular: "atividade",
    plural: "Atividades",
    writePermission: "crm.write",
    deletePermission: "crm.admin",
    backTo: (r) => (r.deal_id ? `/admin/crm/pipeline/${r.deal_id}` : r.company_id ? `/admin/crm/empresas/${r.company_id}` : "/admin/crm/atividades"),
    prefill: ["company_id", "deal_id"],
    fields: [
      { name: "company_id", label: "Empresa", type: "ref", ref: "companies", span: 3 },
      { name: "deal_id", label: "Negócio", type: "ref", ref: "deals", span: 3, hint: "Informe a empresa, o negócio ou os dois." },
      { name: "type", label: "Tipo", type: "select", options: Object.fromEntries(Object.entries(ACTIVITY_TYPE).filter(([k]) => k !== "stage_change")), required: true, span: 2 },
      { name: "occurred_at", label: "Quando", type: "datetime", required: true, span: 2 },
      { name: "next_action_at", label: "Próximo contato", type: "datetime", span: 2 },
      { name: "description", label: "O que aconteceu", type: "textarea", required: true, max: 4000, span: 6 },
      { name: "outcome", label: "Resultado", type: "text", max: 300, span: 6 },
    ],
  },
  representante: {
    key: "representante",
    table: "crm_representatives",
    singular: "representante",
    plural: "Representantes",
    writePermission: "crm.commissions",
    deletePermission: "crm.admin",
    backTo: () => "/admin/crm/representantes",
    fields: [
      { name: "name", label: "Nome", type: "text", required: true, max: 120 },
      { name: "document", label: "CPF ou CNPJ", type: "document" },
      { name: "email", label: "E-mail", type: "email", span: 2 },
      { name: "phone", label: "Telefone", type: "phone", span: 2 },
      { name: "region", label: "Região de atuação", type: "text", max: 80, span: 2 },
      { name: "states", label: "UFs atendidas", type: "list", span: 6, hint: "Siglas separadas por vírgula. Ex.: SP, RJ" },
      { name: "commission_rate", label: "Comissão padrão (%)", type: "percent", required: true, span: 3 },
      { name: "commission_base", label: "Base da comissão", type: "select", options: COMMISSION_BASE, required: true, span: 3 },
      { name: "active", label: "Ativo", type: "bool", span: 6 },
      { name: "notes", label: "Observações", type: "textarea", max: 2000, span: 6 },
    ],
  },
  socio: {
    key: "socio",
    table: "crm_team_members",
    singular: "pessoa da equipe",
    plural: "Sócios e equipe",
    writePermission: "crm.admin",
    deletePermission: "crm.admin",
    backTo: () => "/admin/crm/equipe",
    fields: [
      { name: "name", label: "Nome", type: "text", required: true, max: 120 },
      { name: "title", label: "Cargo", type: "text", max: 80, placeholder: "CEO, COO, CCO..." },
      { name: "area", label: "Área", type: "select", options: AREA, required: true, span: 3 },
      { name: "email", label: "E-mail", type: "email", span: 3 },
      { name: "responsibilities", label: "Responsabilidades", type: "textarea", max: 2000, span: 6 },
      { name: "active", label: "Ativo", type: "bool", span: 6 },
    ],
  },
  tarefa: {
    key: "tarefa",
    table: "crm_tasks",
    singular: "tarefa",
    plural: "Tarefas",
    writePermission: "crm.write",
    deletePermission: "crm.admin",
    backTo: () => "/admin/crm/tarefas",
    prefill: ["company_id", "deal_id", "assignee_id"],
    fields: [
      { name: "title", label: "Tarefa", type: "text", required: true, max: 200, span: 6 },
      { name: "assignee_id", label: "Responsável", type: "ref", ref: "team", span: 2 },
      { name: "due_date", label: "Prazo", type: "date", span: 2 },
      { name: "priority", label: "Prioridade", type: "select", options: PRIORITY, required: true, span: 2 },
      { name: "area", label: "Área", type: "select", options: AREA, required: true, span: 3 },
      { name: "status", label: "Status", type: "select", options: TASK_STATUS, required: true, span: 3 },
      { name: "company_id", label: "Empresa relacionada", type: "ref", ref: "companies", span: 3 },
      { name: "deal_id", label: "Negócio relacionado", type: "ref", ref: "deals", span: 3 },
      { name: "description", label: "Detalhes", type: "textarea", max: 4000, span: 6 },
    ],
  },
  indicador: {
    key: "indicador",
    table: "crm_kpis",
    singular: "indicador",
    plural: "Indicadores",
    writePermission: "crm.admin",
    deletePermission: "crm.admin",
    backTo: () => "/admin/crm/equipe",
    fields: [
      { name: "name", label: "Nome do indicador", type: "text", required: true, max: 120, span: 6 },
      { name: "owner_id", label: "Responsável", type: "ref", ref: "team", span: 2 },
      { name: "area", label: "Área", type: "select", options: AREA, required: true, span: 2 },
      { name: "unit", label: "Unidade", type: "text", max: 12, span: 2, placeholder: "un, R$, %" },
      { name: "target", label: "Meta", type: "decimal", span: 2 },
      { name: "direction", label: "Sentido", type: "select", options: KPI_DIRECTION, required: true, span: 2 },
      { name: "active", label: "Ativo", type: "bool", span: 2 },
      { name: "period_start", label: "Início do período", type: "date", span: 3 },
      { name: "period_end", label: "Fim do período", type: "date", span: 3 },
      { name: "description", label: "Como é medido", type: "textarea", max: 2000, span: 6 },
    ],
  },
  medicao: {
    key: "medicao",
    table: "crm_kpi_entries",
    singular: "medição",
    plural: "Medições",
    writePermission: "crm.write",
    deletePermission: "crm.admin",
    backTo: () => "/admin/crm/equipe",
    prefill: ["kpi_id"],
    fields: [
      { name: "kpi_id", label: "Indicador", type: "ref", ref: "kpis", required: true, createOnly: true, span: 6 },
      { name: "value", label: "Valor medido", type: "decimal", required: true },
      { name: "recorded_on", label: "Data", type: "date", required: true },
      { name: "note", label: "Observação", type: "text", max: 300, span: 6 },
    ],
  },
};

/** Valores padrão para um registro novo. */
export const DEFAULTS: Partial<Record<EntityKey, Record<string, unknown>>> = {
  empresa: { kind: "retailer", relationship: "prospect" },
  diagnostico: { performed_at: "today" },
  mercadoria: { condition: "new", status: "available", unit: "un" },
  procurado: { status: "open", unit: "un" },
  negocio: { stage: "prospecting" },
  atividade: { type: "call", occurred_at: "now" },
  representante: { commission_base: "value", commission_rate: 0, active: true },
  socio: { area: "commercial", active: true },
  tarefa: { priority: "medium", status: "todo", area: "commercial" },
  indicador: { area: "commercial", direction: "up", unit: "un", active: true },
  medicao: { recorded_on: "today" },
};

export function isEntityKey(v: string): v is EntityKey {
  return v in ENTITIES;
}
