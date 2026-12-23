/** Regras do quadro do funil (sem acesso ao banco: testável). */

export type Stage = { id: string; code: string; name: string; is_won: boolean; is_lost: boolean };
export type Deal = {
  id: string; stage_id: string; lead_id: string | null; customer_id: string | null; title: string;
  company_name: string; city: string | null; state: string | null; rating: string | null;
  estimated_value: number | null; owner_name: string | null; next_contact_at: string | null;
  stage_changed_at: string; lost_reason: string | null;
};
export type Move = { id: string; to: string };
export type Column = { stage: Stage; deals: Deal[]; count: number; value: number };

/**
 * Monta as colunas aplicando mudanças ainda não confirmadas pelo servidor. "totals" são os números
 * da etapa inteira (podem incluir cartões que não estão na tela), por isso são ajustados, não recontados.
 */
export function buildColumns(stages: Stage[], deals: Deal[], totals: Record<string, { count: number; value: number }>, moves: Move[]): Column[] {
  const target = new Map(moves.map((m) => [m.id, m.to]));
  const columns = new Map(stages.map((stage) => [stage.id, { stage, deals: [] as Deal[], count: totals[stage.id]?.count ?? 0, value: totals[stage.id]?.value ?? 0 }]));
  const arrived: Deal[] = [];
  for (const deal of deals) {
    const to = target.get(deal.id);
    if (to && to !== deal.stage_id && columns.has(to)) {
      const from = columns.get(deal.stage_id)!;
      const dest = columns.get(to)!;
      from.count -= 1; dest.count += 1;
      from.value -= deal.estimated_value ?? 0; dest.value += deal.estimated_value ?? 0;
      arrived.push({ ...deal, stage_id: to });
    } else {
      columns.get(deal.stage_id)?.deals.push(deal);
    }
  }
  for (const deal of arrived) columns.get(deal.stage_id)!.deals.unshift(deal);
  return stages.map((s) => columns.get(s.id)!);
}

/** Próxima etapa em aberto ou "Venda fechada". Encerradas não avançam. */
export function nextStage(stages: Stage[], current: string): Stage | null {
  const i = stages.findIndex((s) => s.id === current);
  if (i < 0 || stages[i]!.is_won || stages[i]!.is_lost) return null;
  return stages.slice(i + 1).find((s) => !s.is_lost) ?? null;
}

export function daysIn(since: string, now = Date.now()): string {
  const days = Math.floor((now - new Date(since).getTime()) / 86_400_000);
  return days < 1 ? "menos de 1 dia nesta etapa" : `${days} ${days === 1 ? "dia" : "dias"} nesta etapa`;
}
