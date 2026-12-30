/** Captação e campanhas: textos, contas e links (sem banco nem Zod: testável e vai para o celular). */
export type Audience = "buyer" | "supplier";
export const AUDIENCES: Record<Audience, { label: string; one: string; path: string }> = {
  buyer: { label: "Lojistas", one: "lojista", path: "/calculadora" },
  supplier: { label: "Fornecedores", one: "fornecedor", path: "/vender-estoque" },
};

/** Palpite pelo nome da empresa; quem decide é a equipe. As mesmas palavras estão em company_side(), no banco. */
export function companySide(name: string): Audience | null {
  const n = name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  if (/distribuid|atacad|industria|fabrica|importador/.test(n)) return "supplier";
  return /papelaria|livraria|bazar|boutique|\blojas?\b|mercado|mercearia|magazine/.test(n) ? "buyer" : null;
}

/** Funil do fornecedor, separado do funil de lojistas. */
export const SUPPLIER_STAGES = {
  new: { label: "Novo", tone: "blue" }, qualified: { label: "Qualificado", tone: "blue" }, contacted: { label: "Contato feito", tone: "blue" }, diagnosis: { label: "Diagnóstico", tone: "blue" },
  proposal: { label: "Proposta", tone: "blue" }, negotiation: { label: "Negociação", tone: "blue" }, won: { label: "Virou fornecedor", tone: "green" }, lost: { label: "Perdido", tone: "red" },
} as const;
export type SupplierStage = keyof typeof SUPPLIER_STAGES;
/** "Virou fornecedor" só acontece pelo botão próprio. */
export const MOVABLE_STAGES = (Object.keys(SUPPLIER_STAGES) as SupplierStage[]).filter((s) => s !== "won");
export const isOpenStage = (s: string) => s !== "won" && s !== "lost";

export const IDLE_TIMES = { "3": "Até 3 meses", "6": "De 3 a 6 meses", "12": "De 6 meses a 1 ano", more: "Mais de 1 ano" } as const;
export type IdleTime = keyof typeof IDLE_TIMES;

export const CAMPAIGN_CHANNELS = {
  instagram: "Instagram", facebook: "Facebook", google: "Google", whatsapp: "WhatsApp", email: "E-mail", event: "Feira ou evento", referral: "Indicação", list: "Lista ou prospecção", other: "Outro",
} as const;
export type CampaignChannel = keyof typeof CAMPAIGN_CHANNELS;

export const LEGAL_BASES = {
  consent: { label: "Consentimento", hint: "A própria pessoa autorizou." },
  legitimate_interest: { label: "Interesse legítimo", hint: "Contato comercial com empresa, que ela pode recusar." },
  contract: { label: "Contrato ou negociação", hint: "Já existe negócio ou pedido dela." },
} as const;
export type LegalBasis = keyof typeof LEGAL_BASES;
export const CONTACT_KINDS = { company: "Da empresa (geral, público)", person: "De uma pessoa" } as const;
export type ContactKind = keyof typeof CONTACT_KINDS;

export const PRIVACY_KINDS = {
  opt_out: { label: "Não quero mais ser contatado", short: "Não contatar" }, access: { label: "Quero saber quais dados vocês têm", short: "Ver os dados" },
  correction: { label: "Quero corrigir meus dados", short: "Corrigir os dados" }, deletion: { label: "Quero que apaguem meus dados", short: "Apagar os dados" },
} as const;
export type PrivacyKind = keyof typeof PRIVACY_KINDS;

/** "feira, Papelaria ,feira" → ["feira", "Papelaria"]. */
export function readTags(text: string): string[] {
  const seen = new Map<string, string>();
  for (const t of text.split(/[,;\n]/).map((x) => x.trim().replace(/\s+/g, " ")).filter(Boolean)) if (!seen.has(t.toLowerCase())) seen.set(t.toLowerCase(), t);
  return [...seen.values()];
}

/** Nome da campanha → parte do link: "Volta às Aulas RS" → "volta-as-aulas-rs". */
export const campaignCode = (name: string) => name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60).replace(/-+$/, "");

const MEDIUM: Partial<Record<CampaignChannel, string>> = { google: "cpc", instagram: "social", facebook: "social", whatsapp: "mensagem", email: "email", event: "evento", referral: "indicacao" };
export function campaignLink(origin: string, c: { audience: Audience; channel: string; code: string }): string {
  const q = new URLSearchParams({ utm_source: c.channel, utm_medium: MEDIUM[c.channel as CampaignChannel] ?? "outro", utm_campaign: c.code });
  return `${origin}${AUDIENCES[c.audience].path}?${q}`;
}

export const TRACK_KEYS = ["utm_source", "utm_medium", "utm_campaign", "utm_content", "utm_term"] as const;
export type Track = Partial<Record<(typeof TRACK_KEYS)[number] | "referrer", string>>;
/** De onde a visita veio. De outros sites, guarda só o endereço principal, sem a página. */
export function readTrack(search: string, referrer: string, host: string): Track {
  const q = new URLSearchParams(search), out: Track = {};
  for (const k of TRACK_KEYS) { const v = q.get(k)?.trim().slice(0, 100); if (v) out[k] = v; }
  try { const from = new URL(referrer).hostname; if (from && from !== host) out.referrer = from.slice(0, 200); } catch { /* visita direta */ }
  return out;
}

export type CampaignRow = {
  id: string; name: string; audience: Audience; channel: string; code: string; active: boolean; starts_on: string | null; ends_on: string | null; notes: string | null;
  captures: number; leads: number; qualified: number; contacted: number; meetings: number; opportunities: number; proposals: number; won: number; revenue: number | null; spend: number | null;
};
export type CampaignReport = { model: "first" | "last"; window_days: number; campaigns: CampaignRow[]; none: Record<Audience, { captures: number; leads: number; qualified: number }> };

const div = (a: number | null, b: number) => (a === null || !b ? null : a / b);
/** Sem gasto anotado ou sem leads, o custo fica nulo: nunca zero. */
export function campaignKpis(c: Pick<CampaignRow, "leads" | "qualified" | "contacted" | "revenue" | "spend">) {
  const spend = c.spend === null ? null : Number(c.spend), revenue = c.revenue === null ? null : Number(c.revenue);
  return {
    cpl: div(spend, c.leads), cpql: div(spend, c.qualified), qualifiedPct: div(c.qualified * 100, c.leads), contactedPct: div(c.contacted * 100, c.leads),
    /** Quantos reais de venda para cada real gasto. */
    returned: spend === null ? null : div(revenue ?? 0, spend),
  };
}
export function campaignTotals(rows: CampaignRow[]): CampaignRow | null {
  if (!rows.length) return null;
  const sum = (k: "captures" | "leads" | "qualified" | "contacted" | "meetings" | "opportunities" | "proposals" | "won") => rows.reduce((n, r) => n + r[k], 0);
  const money = (k: "revenue" | "spend") => (rows.some((r) => r[k] !== null) ? rows.reduce((n, r) => n + Number(r[k] ?? 0), 0) : null);
  return { ...rows[0]!, captures: sum("captures"), leads: sum("leads"), qualified: sum("qualified"), contacted: sum("contacted"), meetings: sum("meetings"), opportunities: sum("opportunities"), proposals: sum("proposals"), won: sum("won"), revenue: money("revenue"), spend: money("spend") };
}
