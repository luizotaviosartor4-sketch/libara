/** Regras do quadro do funil (sem acesso ao banco: testável). */

export type Stage = { id: string; code: string; name: string; is_won: boolean; is_lost: boolean; closing: boolean };
/** O funil tem duas partes: prospecção (SDR) e fechamento (closer). */
export type Phase = "prospecting" | "closing";
/** Etapa como coluna do quadro. "id" é o da coluna; "real", o da etapa no banco: "Perdido" aparece nas duas partes. */
export type BoardStage = Stage & { real: string; phase: Phase };
export type Deal = {
  id: string; stage_id: string; lead_id: string | null; customer_id: string | null; title: string;
  company_name: string; city: string | null; state: string | null; rating: string | null;
  estimated_value: number | null; owner_name: string | null; next_contact_at: string | null;
  stage_changed_at: string; lost_reason: string | null;
  closing: boolean; owner_id: string | null; owner_sells: boolean | null; sdr_name: string | null; handoff_note: string | null;
};
export type Move = { id: string; to: string };
export type Column<S extends Stage = Stage> = { stage: S; deals: Deal[]; count: number; value: number };

const phaseOf = (closing: boolean): Phase => (closing ? "closing" : "prospecting");
const columnId = (stage: Stage, closing: boolean) => (stage.is_lost ? `${stage.id}:${phaseOf(closing)}` : stage.id);

type Row = Deal & { stage_count: number; stage_value: number };
/** Resposta do banco → colunas das duas partes, com "Perdido" separado em cada uma. */
export function splitBoard(stages: Stage[], rows: Row[]) {
  const of = (closing: boolean) => stages.filter((s) => s.is_lost || s.closing === closing).map((s): BoardStage => ({ ...s, id: columnId(s, closing), real: s.id, phase: phaseOf(closing) }));
  const byId = new Map(stages.map((s) => [s.id, s]));
  const totals: Record<string, { count: number; value: number }> = {};
  const deals = rows.map(({ stage_count, stage_value, ...deal }): Deal => {
    const id = columnId(byId.get(deal.stage_id)!, deal.closing);
    totals[id] ??= { count: Number(stage_count), value: Number(stage_value) };
    return { ...deal, stage_id: id };
  });
  return { stages: [...of(false), ...of(true)], deals, totals };
}

/** Passar e devolver são ações próprias, com resumo ou motivo. O banco confere as mesmas regras. */
export const needsPass = (d: Pick<Deal, "closing" | "owner_id" | "owner_sells">, sells: boolean) => !d.closing && (!sells || (d.owner_id !== null && !d.owner_sells));
export const wasPassed = (d: Pick<Deal, "closing" | "sdr_name">) => d.closing && d.sdr_name !== null;

/**
 * Monta as colunas aplicando mudanças ainda não confirmadas pelo servidor. "totals" são os números
 * da etapa inteira (podem incluir cartões que não estão na tela), por isso são ajustados, não recontados.
 */
export function buildColumns<S extends Stage>(stages: S[], deals: Deal[], totals: Record<string, { count: number; value: number }>, moves: Move[]): Column<S>[] {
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
export function nextStage<S extends Stage>(stages: S[], current: string): S | null {
  const i = stages.findIndex((s) => s.id === current);
  if (i < 0 || stages[i]!.is_won || stages[i]!.is_lost) return null;
  return stages.slice(i + 1).find((s) => !s.is_lost) ?? null;
}

export function daysIn(since: string, now = Date.now()): string {
  const days = Math.floor((now - new Date(since).getTime()) / 86_400_000);
  return days < 1 ? "menos de 1 dia nesta etapa" : `${days} ${days === 1 ? "dia" : "dias"} nesta etapa`;
}
