/** Lembretes automáticos: os prazos ficam em settings.reminders e quem confere é o banco (run_reminders). */
export const REMINDERS = [
  { id: "lead_due", label: "Contato com lead", text: "No dia marcado para o próximo contato.", who: "Responsável pelo lead" },
  { id: "deal_stalled", label: "Negociação parada", text: "Sem mudar de etapa e sem contato novo.", who: "Responsável pela negociação", days: 7, unit: "dias sem novidade" },
  { id: "proposal_expiring", label: "Proposta sem resposta", text: "Perto de vencer e o cliente ainda não respondeu.", who: "Responsável pela negociação", days: 2, unit: "dias antes de vencer" },
  { id: "customer_inactive", label: "Cliente parou de comprar", text: "Cliente aprovado que já comprou e sumiu.", who: "Vendedor do cliente", days: 45, unit: "dias sem comprar" },
  { id: "bill_overdue", label: "Parcela atrasada", text: "No dia seguinte ao vencimento.", who: "Quem cuida do financeiro" },
  { id: "task_due", label: "Tarefa", text: "No dia do prazo.", who: "Responsável pela tarefa" },
] as const satisfies readonly { id: string; label: string; text: string; who: string; days?: number; unit?: string }[];

export type ReminderSettings = Record<string, { on: boolean; days?: number }>;

/** Valores do formulário a partir do que está salvo; o que faltar usa o padrão. */
export function remindersToForm(saved: unknown): Record<string, string> {
  const s = (saved && typeof saved === "object" ? saved : {}) as Partial<ReminderSettings>;
  return Object.fromEntries(REMINDERS.flatMap((r) => [
    [r.id, s[r.id]?.on === false ? "" : "on"],
    ...("days" in r ? [[`${r.id}_days`, String(s[r.id]?.days ?? r.days)]] : []),
  ]));
}

export function remindersFromForm(values: Record<string, string>): { value: ReminderSettings } | { fields: Record<string, string> } {
  const value: ReminderSettings = {}, fields: Record<string, string> = {};
  for (const r of REMINDERS) {
    value[r.id] = { on: values[r.id] === "on" };
    if (!("days" in r)) continue;
    const text = (values[`${r.id}_days`] ?? "").trim(), days = Number(text);
    if (/^\d{1,3}$/.test(text) && days >= 1 && days <= 365) value[r.id]!.days = days;
    else fields[`${r.id}_days`] = "De 1 a 365 dias";
  }
  return Object.keys(fields).length ? { fields } : { value };
}
