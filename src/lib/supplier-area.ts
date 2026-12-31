import { formatQty } from "./products";

/** O que o fornecedor vê dos lotes dele. Tudo sai pronto do banco (supplier_lots, supplier_lot): sem comprador e sem o preço da loja. */
export type SupplierStage = "review" | "fix" | "approved" | "selling" | "paused" | "reserved" | "sold" | "closed";
export type SupplierLot = {
  id: string; title: string; unit: string; stage: SupplierStage; price: number | null; at: string;
  /** à venda, esperando confirmação, para separar e vendido (separar faz parte do vendido) */
  left: number; hold: number; prepare: number; sold: number;
  missing: string[]; cover: string | null;
};
export type SaleStep = "confirmed" | "ready" | "shipped" | "delivered";
export type SupplierLotFull = SupplierLot & {
  description: string | null; category: string | null; condition: string | null; place: string | null; until: string | null; rule: string | null; editable: boolean;
  photos: { id: string; path: string; mine: boolean }[];
  sales: { number: string; at: string | null; quantity: number; step: SaleStep }[];
};

export const STAGES: Record<SupplierStage, { label: string; tone: "neutral" | "amber" | "blue" | "red" | "green"; text: string }> = {
  review: { label: "Em análise", tone: "amber", text: "A LIBARA está conferindo os dados antes de oferecer aos lojistas." },
  fix: { label: "Precisa de ajuste", tone: "red", text: "Falta acertar alguma informação para seguir. Fale com a LIBARA para completar." },
  approved: { label: "Aprovado", tone: "blue", text: "Conferido. A LIBARA está preparando para colocar à venda." },
  selling: { label: "À venda", tone: "green", text: "A LIBARA está oferecendo aos lojistas. As vendas aparecem aqui." },
  paused: { label: "Pausado", tone: "amber", text: "Parou de ser oferecido até alguma informação ser atualizada. Fale com a LIBARA." },
  reserved: { label: "Reservado", tone: "amber", text: "Um lojista reservou. Falta fechar a venda." },
  sold: { label: "Vendido", tone: "green", text: "Todo o lote foi vendido." },
  closed: { label: "Encerrado", tone: "neutral", text: "Este lote não está mais sendo oferecido." },
};
export const SALE_STEPS: Record<SaleStep, { label: string; tone: "amber" | "blue" | "green" }> = {
  confirmed: { label: "Separar", tone: "amber" }, ready: { label: "Pronto para envio", tone: "blue" }, shipped: { label: "Enviado", tone: "blue" }, delivered: { label: "Entregue", tone: "green" },
};

/** Uma lista por momento, na ordem do que pede atenção. O lote com venda para separar sobe, esteja onde estiver. */
export function groupLots(lots: SupplierLot[]): { key: "prepare" | "fix" | "selling" | "review" | "done"; title: string; items: SupplierLot[] }[] {
  const of = (l: SupplierLot) => l.prepare > 0 ? "prepare" : l.stage === "fix" || l.stage === "paused" ? "fix" : l.stage === "selling" || l.stage === "reserved" ? "selling" : l.stage === "sold" || l.stage === "closed" ? "done" : "review";
  return ([["prepare", "Venda para separar"], ["fix", "Precisa de atenção"], ["selling", "À venda"], ["review", "Em análise"], ["done", "Vendidos e encerrados"]] as const)
    .map(([key, title]) => ({ key, title, items: lots.filter((l) => of(l) === key) })).filter((g) => g.items.length > 0);
}

/** Quanto do lote já saiu, de 0 a 100. */
export function soldShare(l: Pick<SupplierLot, "left" | "hold" | "sold">): number {
  const total = l.left + l.hold + l.sold;
  return total > 0 ? Math.min(100, Math.round((l.sold / total) * 100)) : 0;
}

/** A linha que resume o lote na lista. */
export function lotLine(l: SupplierLot): string {
  if (l.stage === "sold") return l.sold > 0 ? `${formatQty(l.sold, l.unit)} no total` : "Lote vendido";
  if (l.sold > 0) return `${formatQty(l.sold, l.unit)} de ${formatQty(l.left + l.hold + l.sold, l.unit)} já ${l.sold === 1 ? "vendido" : "vendidos"}`;
  return formatQty(l.left + l.hold, l.unit);
}
