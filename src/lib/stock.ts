export const OUT_REASONS = [
  ["loss", "Perda ou avaria"], ["internal", "Uso interno"], ["sample", "Amostra ou brinde"], ["supplier_return", "Devolução ao fornecedor"], ["other", "Outro motivo"],
] as const;
const REASON = Object.fromEntries(OUT_REASONS) as Record<string, string>;

const TYPE: Record<string, string> = {
  purchase_in: "Compra", return_in: "Devolução de cliente", adjustment_in: "Outra entrada", adjustment_out: "Saída",
  sale_out: "Venda", cancel_in: "Venda cancelada", inventory: "Acerto de contagem",
};
/** Nome do lançamento como a equipe fala. */
export function movementLabel(m: { type: string; reason: string | null; reversal_of: number | null }): string {
  if (m.reversal_of !== null) return "Lançamento desfeito";
  return (m.type === "adjustment_out" && REASON[m.reason ?? ""]) || TYPE[m.type] || "Movimentação";
}

/** Dias corridos desde a data. */
export const daysSince = (iso: string, now = Date.now()) => Math.max(0, Math.floor((now - Date.parse(iso)) / 86_400_000));

/** Custo médio depois de uma compra: mesma conta do banco (apply_stock_movement). */
export function averageCost(stock: number, cost: number | null, quantity: number, unitCost: number): number {
  const held = Math.max(stock, 0);
  if (cost === null || held + quantity === 0) return unitCost;
  return Math.round(((held * cost + quantity * unitCost) / (held + quantity)) * 10_000) / 10_000;
}

/** Quanto da barra preencher: cheia com o triplo do mínimo. Sem mínimo definido, não há o que comparar. */
export const stockLevel = (available: number, min: number) => (min > 0 ? Math.max(0, Math.min(100, (available / (min * 3)) * 100)) : null);
