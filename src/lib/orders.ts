import { addDays, dayText, todayBR } from "./proposals";
import { formatBRL } from "./utils/format";

/** Situações de um pedido, na ordem em que acontecem. Regras no banco: 20261225000100_os_orders.sql. */
export const ORDER_SITUATIONS = {
  pending: { label: "Aguardando confirmação", tone: "amber" }, confirmed: { label: "Aguardando separação", tone: "blue" }, picking: { label: "Em separação", tone: "blue" },
  ready: { label: "Pronto para envio", tone: "blue" }, shipped: { label: "Enviado", tone: "blue" }, delivered: { label: "Entregue", tone: "green" },
  issue: { label: "Com ocorrência", tone: "red" }, cancelled: { label: "Cancelado", tone: "neutral" },
} as const;
export type OrderSituation = keyof typeof ORDER_SITUATIONS;
export type OrderStatus = Exclude<OrderSituation, "issue">;
/** Resposta de orders_summary(). */
export type OrdersSummary = { total: number; stages: Partial<Record<OrderSituation, number>>; pending_value: number; sales_month: number; sales_month_value: number; open_value: number; overdue_value: number; overdue: number; missing: number };
export const STEPS = ["pending", "confirmed", "picking", "ready", "shipped", "delivered"] as const satisfies readonly OrderStatus[];
export const situationLabel = (s: OrderSituation, pickup: boolean) => (s === "ready" && pickup ? "Pronto para retirada" : ORDER_SITUATIONS[s].label);

/** Próxima etapa depois da venda confirmada, com o texto do botão. */
export function nextStep(status: OrderStatus, pickup: boolean): { to: OrderStatus; label: string; done: string } | null {
  if (status === "confirmed") return { to: "picking", label: "Começar separação", done: "Em separação" };
  if (status === "picking") return { to: "ready", label: pickup ? "Pronto para retirada" : "Pronto para envio", done: pickup ? "Pronto para retirada" : "Pronto para envio" };
  if (status === "ready") return pickup ? { to: "delivered", label: "Cliente retirou", done: "Entregue" } : { to: "shipped", label: "Enviar", done: "Enviado" };
  return status === "shipped" ? { to: "delivered", label: "Foi entregue", done: "Entregue" } : null;
}
export function previousStep(status: OrderStatus, pickup: boolean): OrderStatus | null {
  if (status === "delivered") return pickup ? "ready" : "shipped";
  return ({ picking: "confirmed", ready: "picking", shipped: "ready" } as Partial<Record<OrderStatus, OrderStatus>>)[status] ?? null;
}

export const PAYMENT_METHODS = { pix: "Pix", boleto: "Boleto", bank_transfer: "Transferência", credit_card: "Cartão", cash: "Dinheiro" } as const;
export type PaymentMethod = keyof typeof PAYMENT_METHODS;
export const PAYMENTS = {
  open: { label: "A receber", tone: "neutral" }, overdue: { label: "Pagamento atrasado", tone: "red" }, paid: { label: "Pago", tone: "green" },
} as const;
export type PaymentSituation = keyof typeof PAYMENTS;

export type Installment = { due_date: string; amount: number };
/** Divide em parcelas iguais; os centavos que sobram vão na primeira. */
export function splitInstallments(total: number, days: number[], start = todayBR()): Installment[] {
  const cents = Math.round(total * 100);
  const each = Math.floor(cents / days.length);
  return days.map((d, i) => ({ due_date: addDays(start, d), amount: (i ? each : cents - each * (days.length - 1)) / 100 }));
}
/** "28 dias no boleto" → boleto em 28 dias; "30/60/90" → três parcelas. Só uma sugestão: a pessoa confere. */
export function readTerms(text: string | null): { method: PaymentMethod | null; days: number[] } {
  const t = (text ?? "").toLowerCase();
  const method = /boleto/.test(t) ? "boleto" : /pix/.test(t) ? "pix" : /cart[ãa]o/.test(t) ? "credit_card" : /transfer|ted|dep[óo]sito/.test(t) ? "bank_transfer" : /dinheiro/.test(t) ? "cash" : null;
  const found = /\d{1,3}(?:\s*[/,]\s*\d{1,3})+|\d{1,3}(?=\s*(?:dias|d\b))/.exec(t)?.[0];
  const days = (found?.match(/\d+/g) ?? []).map(Number).filter((d) => d <= 365);
  return { method, days: days.length && days.length <= 24 ? days : [0] };
}

export type Address = { recipient?: string | null; zip_code?: string | null; street?: string | null; number?: string | null; complement?: string | null; district?: string | null; city?: string | null; state?: string | null };
export const addressLines = (a: Address): string[] => (a.street ? [
  [a.street, a.number, a.complement].filter(Boolean).join(", "), `${a.district}, ${a.city}/${a.state}`, `CEP ${(a.zip_code ?? "").replace(/^(\d{5})(\d{3})$/, "$1-$2")}`,
] : []);

type MessageData = { number: string; contact: string | null; company: string; status: OrderStatus; pickup: boolean; total: number; items: { name: string; quantity: string }[];
  carrier: string | null; tracking: string | null; installments: { due_date: string; amount: number; open: number }[] };
/** Mensagem para avisar o cliente, conforme a etapa. O sistema só abre o WhatsApp: quem envia é a pessoa. */
export function orderMessage(o: MessageData): string {
  const hello = `Olá${o.contact ? `, ${o.contact.split(" ")[0]}` : ""}!`;
  const id = `pedido *${o.number}*`;
  const goods = ["", ...o.items.map((i) => `• ${i.quantity} de ${i.name}`), "", `*Total: ${formatBRL(o.total)}*`];
  const due = o.installments.filter((i) => i.open > 0).map((i) => `Vencimento ${dayText(i.due_date)}: ${formatBRL(i.open)}`);
  const body: Record<OrderStatus, string[]> = {
    pending: [`${hello} Seu ${id} na ${o.company} está anotado. Posso confirmar?`, ...goods],
    confirmed: [`${hello} Seu ${id} na ${o.company} está confirmado.`, ...goods, ...due, "", "Aviso assim que ele sair."],
    picking: [`${hello} Já estamos separando o seu ${id} na ${o.company}.`],
    ready: [o.pickup ? `${hello} Seu ${id} está pronto. Já pode retirar na ${o.company}.` : `${hello} Seu ${id} está separado e sai em breve.`],
    shipped: [`${hello} Seu ${id} saiu para entrega.`, ...(o.carrier ? [`Transportadora: ${o.carrier}`] : []), ...(o.tracking ? [`Rastreio: ${o.tracking}`] : [])],
    delivered: [`${hello} Seu ${id} consta como entregue. Chegou tudo certo?`],
    cancelled: [`${hello} Seu ${id} foi cancelado. Qualquer dúvida, é só chamar.`],
  };
  return body[o.status].join("\n").replace(/\u00a0/g, " ");
}

/** "R$ 1.234" até mil; depois "R$ 12,3 mil". O valor exato aparece nas tabelas. */
export const shortBRL = (n: number) => new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL", notation: Math.abs(n) >= 1000 ? "compact" : "standard", maximumFractionDigits: Math.abs(n) >= 1000 ? 1 : n % 1 ? 2 : 0, minimumFractionDigits: Math.abs(n) < 1000 && n % 1 ? 2 : 0 }).format(n).replace(/\u00a0/g, " ");
