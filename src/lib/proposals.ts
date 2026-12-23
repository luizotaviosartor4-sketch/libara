import { formatQty } from "./products";
import { formatBRL } from "./utils/format";

export const SITUATIONS = {
  draft: { label: "Rascunho", tone: "neutral" }, pending: { label: "Aguardando aprovação", tone: "amber" }, sent: { label: "Aguardando resposta", tone: "blue" },
  expired: { label: "Vencida", tone: "amber" }, accepted: { label: "Aceita", tone: "green" }, rejected: { label: "Recusada", tone: "red" },
} as const;
export type Situation = keyof typeof SITUATIONS;

const cents = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;
/** Total da linha, com o mesmo arredondamento do banco. */
export const lineTotal = (price: number, quantity: number) => cents(Number((price * quantity).toFixed(6)));
/** Desconto sobre o preço do cliente, em %. Preço maior que o dele não é desconto. */
export const discountOf = (list: number, price: number) => (list > price ? Math.round((1 - price / list) * 10_000) / 100 : 0);
export const priceWithDiscount = (list: number, percent: number) => cents(Number((list * (1 - percent / 100)).toFixed(6)));
/** 1234.5 → "1.234,50", para preencher campo de dinheiro. */
export const moneyText = (n: number) => n.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** "2026-12-30" → "30/12/2026", sem passar por fuso horário. */
export const dayText = (day: string | null) => (day ? day.split("-").reverse().join("/") : "Sem data");
export const todayBR = (now = new Date()) => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(now);
export const addDays = (day: string, n: number) => new Date(Date.parse(day) + n * 86_400_000).toISOString().slice(0, 10);
export function validityText(day: string | null, today = todayBR()): string {
  if (!day) return "Sem data de validade";
  const left = Math.round((Date.parse(day) - Date.parse(today)) / 86_400_000);
  if (left < 0) return `Venceu em ${dayText(day)}`;
  return left === 0 ? "Vence hoje" : left === 1 ? "Vence amanhã" : `Vale até ${dayText(day)}`;
}

export type MessageData = {
  number: string; contact: string | null; company: string; items: { name: string; quantity: number; unit: string; price: number }[];
  shipping: number; total: number; payment: string | null; delivery: string | null; conditions: string | null; validUntil: string | null;
};
/** Mensagem pronta para o WhatsApp. Quem confere e envia é a pessoa. */
export function proposalMessage(p: MessageData): string {
  const nbsp = (s: string) => s.replace(/\u00a0/g, " ");
  return nbsp([
    `Olá${p.contact ? `, ${p.contact.split(" ")[0]}` : ""}! Segue a proposta *${p.number}* da ${p.company}:`, "",
    ...p.items.map((i) => `• ${i.name}\n   ${formatQty(i.quantity, i.unit)} x ${formatBRL(i.price)} = ${formatBRL(lineTotal(i.price, i.quantity))}`), "",
    ...(p.shipping > 0 ? [`Frete: ${formatBRL(p.shipping)}`] : []), `*Total: ${formatBRL(p.total)}*`,
    ...(p.payment ? [`Pagamento: ${p.payment}`] : []), ...(p.delivery ? [`Entrega: ${p.delivery}`] : []), ...(p.conditions ? [p.conditions] : []),
    ...(p.validUntil ? [`Válida até ${dayText(p.validUntil)}.`] : []),
  ].join("\n"));
}
