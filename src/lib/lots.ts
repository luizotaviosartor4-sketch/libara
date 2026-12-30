import { formatDate } from "./utils/format";
import { formatQty } from "./products";

/** Lote: mercadoria que um fornecedor quer vender. As regras valem no banco (set_lot_status); aqui, textos e botões. */
export const LOT_STATUS = {
  draft: { label: "Rascunho", tone: "neutral" },
  review: { label: "Em análise", tone: "amber" },
  approved: { label: "Aprovado", tone: "blue" },
  rejected: { label: "Devolvido para correção", tone: "red" },
  published: { label: "Publicado", tone: "green" },
  reserved: { label: "Reservado", tone: "amber" },
  sold: { label: "Vendido", tone: "green" },
  closed: { label: "Encerrado", tone: "neutral" },
} as const;
export type LotStatus = keyof typeof LOT_STATUS;

export const EVIDENCE = {
  unverified: { label: "Não verificado", tone: "neutral", hint: "Ninguém conferiu ainda." },
  possible: { label: "Possível oportunidade", tone: "amber", hint: "Há sinais, mas falta prova." },
  confirmed: { label: "Estoque confirmado", tone: "green", hint: "Visto por alguém da equipe ou provado com foto, nota ou relatório." },
  discarded: { label: "Descartado", tone: "red", hint: "O estoque não existe ou não serve." },
} as const;
export type Evidence = keyof typeof EVIDENCE;

export const CONDITIONS = {
  new: "Novo", discontinued: "Novo, fora de linha", open_box: "Caixa aberta", damaged_box: "Embalagem danificada", used: "Usado", defective: "Com defeito",
} as const;
export type Condition = keyof typeof CONDITIONS;
export const FREIGHTS = { supplier: "Por conta do fornecedor", buyer: "Por conta do comprador", negotiable: "A combinar" } as const;
export type Freight = keyof typeof FREIGHTS;

export type LotMove = { to: LotStatus; label: string; needs: "lots.write" | "lots.approve" | "sales.write"; note?: { label: string; hint?: string; required: boolean }; quiet?: boolean; done: string };
const close: LotMove = { to: "closed", label: "Encerrar lote", needs: "lots.write", quiet: true, done: "Lote encerrado.", note: { label: "Motivo", hint: "Por exemplo: o fornecedor vendeu para outra empresa.", required: true } };

/** O que dá para fazer a partir de cada situação. O primeiro é o caminho normal. */
export const LOT_MOVES: Record<LotStatus, LotMove[]> = {
  draft: [{ to: "review", label: "Enviar para análise", needs: "lots.write", done: "Lote enviado para análise." }, close],
  review: [
    { to: "approved", label: "Aprovar", needs: "lots.approve", done: "Lote aprovado.", note: { label: "Observação", hint: "Opcional.", required: false } },
    { to: "rejected", label: "Devolver para correção", needs: "lots.approve", quiet: true, done: "Lote devolvido.", note: { label: "O que precisa corrigir", required: true } },
    { to: "draft", label: "Voltar para rascunho", needs: "lots.write", quiet: true, done: "Lote voltou para rascunho." }, close],
  rejected: [{ to: "review", label: "Enviar de novo", needs: "lots.write", done: "Lote enviado para análise." }, close],
  approved: [{ to: "published", label: "Publicar", needs: "lots.write", done: "Lote publicado." }, close],
  published: [
    { to: "reserved", label: "Reservar", needs: "sales.write", done: "Lote reservado.", note: { label: "Para quem é a reserva", required: true } },
    { to: "approved", label: "Tirar do ar", needs: "lots.write", quiet: true, done: "O lote saiu do ar." }, close],
  reserved: [
    { to: "sold", label: "Marcar como vendido", needs: "sales.write", done: "Lote vendido!", note: { label: "Observação", hint: "Opcional. Por exemplo: valor fechado.", required: false } },
    { to: "published", label: "Desfazer a reserva", needs: "sales.write", quiet: true, done: "Reserva desfeita. O lote voltou a ficar publicado." }, close],
  sold: [],
  closed: [{ to: "draft", label: "Reabrir como rascunho", needs: "lots.write", done: "Lote reaberto." }],
};
export function movesFor(status: LotStatus, permissions: readonly string[]): LotMove[] {
  return LOT_MOVES[status].filter((m) => permissions.includes(m.needs) || (m.needs === "sales.write" && permissions.includes("lots.write")));
}
export const canEditLot = (status: LotStatus) => !["reserved", "sold", "closed"].includes(status);

const FIELD_LABEL: Record<string, string> = {
  title: "Nome", supplier_id: "Fornecedor", category_id: "Categoria", description: "Descrição", brand: "Marca", sku: "Código", gtin: "Código de barras", batch_code: "Número do lote",
  quantity: "Quantidade", unit: "Unidade", asking_price: "Preço pedido", min_price: "Preço mínimo", min_order_qty: "Pedido mínimo", condition: "Condição", stock_since: "Em estoque desde",
  city: "Cidade", state: "Estado", freight: "Frete", freight_notes: "Detalhes do frete", payment_terms: "Pagamento", available_until: "Disponível até", manufactured_on: "Fabricação",
  expires_on: "Validade", certification: "Certificação", warranty: "Garantia", restrictions: "Restrições", blocked_channels: "Onde não pode revender", blocked_states: "Estados proibidos", blocked_cities: "Cidades proibidas", legal_issue: "Impedimento legal", notes: "Observações", evidence: "Comprovação",
};
const money = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });

/** "Preço pedido: de R$ 10,00 para R$ 9,00". Textos longos e escolhas de outra tabela só dizem que mudaram. */
export function describeChanges(changes: Record<string, [unknown, unknown]>): string[] {
  const show = (key: string, v: unknown): string | null => {
    if (v === null || v === "") return "vazio";
    if (key === "asking_price" || key === "min_price") return money.format(Number(v));
    if (key === "quantity" || key === "min_order_qty") return Number(v).toLocaleString("pt-BR");
    if (key === "condition") return CONDITIONS[v as Condition] ?? null;
    if (key === "freight") return FREIGHTS[v as Freight] ?? null;
    if (key === "evidence") return EVIDENCE[v as Evidence]?.label ?? null;
    if (["stock_since", "available_until", "manufactured_on", "expires_on"].includes(key)) return dateOnly(String(v));
    if (["title", "brand", "sku", "gtin", "batch_code", "city", "state", "unit"].includes(key)) return String(v);
    return null;
  };
  return Object.entries(changes).filter(([k]) => FIELD_LABEL[k]).map(([k, [from, to]]) => {
    const a = show(k, from), b = show(k, to);
    return a !== null && b !== null && !k.endsWith("_id") ? `${FIELD_LABEL[k]}: de ${a} para ${b}` : `${FIELD_LABEL[k]}: mudou`;
  });
}

/** Data sem hora ("2026-12-31"): ao meio-dia UTC, para não virar o dia anterior no Brasil. */
export const dateOnly = (v: string) => formatDate(`${v.slice(0, 10)}T12:00:00Z`);

type StoreFacts = { condition: string | null; expires_on: string | null; warranty: string | null; certification: string | null; restrictions: string | null };
/** O que o lojista lê sobre a mercadoria. O banco grava o mesmo em products.specs (lot_specs). */
export const storeFacts = (l: StoreFacts): [string, string][] => ([
  ["Condição", l.condition && CONDITIONS[l.condition as Condition]], ["Validade", l.expires_on && dateOnly(l.expires_on)],
  ["Garantia", l.warranty], ["Certificação", l.certification], ["Restrições", l.restrictions],
] as [string, string | null][]).filter((f): f is [string, string] => Boolean(f[1]));

/** Há quanto tempo a mercadoria está parada. */
export function stockAge(since: string | null, now = new Date()): string | null {
  if (!since) return null;
  const days = Math.floor((now.getTime() - Date.parse(`${since}T12:00:00Z`)) / 86_400_000);
  if (days < 0) return null;
  if (days < 60) return days <= 1 ? `${Math.max(days, 0)} dia`.replace("0 dia", "menos de 1 dia") : `${days} dias`;
  const months = Math.floor(days / 30.44);
  return months < 24 ? `${months} meses` : `${Math.floor(months / 12)} anos`;
}
export const lotQty = (quantity: number | null, unit: string) => (quantity ? formatQty(quantity, unit) : quantity === 0 ? "Quantidade esgotada" : "Quantidade não informada");
