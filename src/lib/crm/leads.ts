/** Regras e rótulos da aquisição de lojistas (sem acesso ao banco: testável). */

export const LEAD_RATINGS = ["A", "B", "C"] as const;
export type LeadRating = (typeof LEAD_RATINGS)[number];
export const LEAD_RATING_LABEL: Record<LeadRating, string> = {
  A: "A · alto potencial",
  B: "B · médio potencial",
  C: "C · baixo potencial",
};

/** Sugestões de origem. O campo é livre: a lista só agiliza o preenchimento. */
export const LEAD_SOURCES = ["Indicação", "Visita", "Instagram", "WhatsApp", "Google", "Feira ou evento", "Site"] as const;

export const ACTIVITY_TYPES = ["whatsapp", "call", "visit", "meeting", "email", "note"] as const;
export type ActivityType = (typeof ACTIVITY_TYPES)[number];
export const ACTIVITY_LABEL: Record<string, string> = {
  whatsapp: "WhatsApp",
  call: "Ligação",
  visit: "Visita",
  meeting: "Reunião",
  email: "E-mail",
  note: "Anotação",
  stage_change: "Mudança de etapa",
};

export const CONTACT_FILTERS = { overdue: "Atrasados", today: "Até hoje", none: "Sem próximo contato" } as const;
export type ContactFilter = keyof typeof CONTACT_FILTERS;

// O Brasil não adota horário de verão: Brasília é sempre UTC-3.
const BRT = "-03:00";
/** O dia de hoje em Brasília: 2026-12-29. */
export const brazilDay = (now = new Date()) => dayFmt.format(now);
const dayFmt = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" });

/** "2026-12-23T14:30" (campo datetime-local, horário de Brasília) → ISO em UTC. */
export function localDateTimeToISO(value: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?$/.test(value)) return null;
  const date = new Date(`${value.slice(0, 16)}:00${BRT}`);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

/** ISO → "2026-12-23T14:30" em Brasília, para preencher o campo datetime-local. */
export function isoToLocalDateTime(iso: string): string {
  return new Date(Date.parse(iso) - 3 * 3_600_000).toISOString().slice(0, 16);
}

/** Fim do dia atual em Brasília. */
export function endOfToday(now = new Date()): Date {
  return new Date(`${dayFmt.format(now)}T23:59:59.999${BRT}`);
}

export type ContactSituation = "none" | "overdue" | "today" | "scheduled";
export function contactSituation(next: string | null, now = new Date()): ContactSituation {
  if (!next) return "none";
  const date = new Date(next);
  if (date < now) return "overdue";
  return date <= endOfToday(now) ? "today" : "scheduled";
}

const CONTACT_TYPES: readonly string[] = ["call", "whatsapp", "email", "visit", "meeting"];

/**
 * Último contato e próximo combinado, a partir do histórico. Mesma regra que o banco aplica aos
 * leads: um contato feito cumpre o agendamento já vencido ou marcado para as próximas 24 h.
 */
export function contactsFromHistory(activities: { type: string; occurred_at: string; next_action_at: string | null }[]) {
  let last: string | null = null;
  let next: string | null = null;
  for (const a of [...activities].sort((x, y) => Date.parse(x.occurred_at) - Date.parse(y.occurred_at))) {
    const contact = CONTACT_TYPES.includes(a.type);
    if (contact) last = a.occurred_at;
    if (a.next_action_at) next = a.next_action_at;
    else if (contact && next && Date.parse(next) < Date.parse(a.occurred_at) + 86_400_000) next = null;
  }
  return { last, next };
}

/** "R$ 5.000,50", "5000.50" ou "5.000" → número. Vazio → null; inválido → NaN. */
export function parseMoney(value: string): number | null {
  const v = value.replace(/R\$|\s/g, "");
  if (!v) return null;
  if (/^(\d{1,3}(\.\d{3})+|\d+)(,\d{1,2})?$/.test(v)) return Number(v.replace(/\./g, "").replace(",", "."));
  return /^\d+(\.\d{1,2})?$/.test(v) ? Number(v) : NaN;
}

/** Link do WhatsApp. Só abre a conversa: quem envia a mensagem é a pessoa. */
export function whatsappUrl(phone: string | null): string | null {
  const d = (phone ?? "").replace(/\D/g, "");
  return d.length === 10 || d.length === 11 ? `https://wa.me/55${d}` : null;
}

/** Texto de busca no mesmo formato da coluna "search" (sem acento, sem curingas do filtro). */
export function searchTerm(q: string): string {
  const clean = q.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[%_\\]/g, " ").trim().slice(0, 80);
  // Telefone digitado com máscara: compara só os números, como estão gravados.
  return /^[\d\s()+-]+$/.test(clean) && /\d/.test(clean) ? clean.replace(/\D/g, "") : clean.replace(/\s+/g, "%");
}
