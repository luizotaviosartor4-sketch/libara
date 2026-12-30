import { formatQty, isFractional, unitLabel } from "./products";
import { discountOf } from "./proposals";
import { formatBRL } from "./utils/format";

/** Situação da oferta no lote. Quem calcula é o banco: v_lot_offers. "mine" são as palavras do lojista; "team", as da equipe. */
export const OFFERS = {
  open: { mine: "Aguardando a LIBARA", team: "Para responder", tone: "amber" }, accepted: { mine: "Oferta aceita", team: "Aceita", tone: "green" },
  counter: { mine: "A LIBARA respondeu", team: "Contraproposta enviada", tone: "blue" }, closed: { mine: "Virou pedido", team: "Virou pedido", tone: "green" },
  refused: { mine: "Não deu desta vez", team: "Recusada", tone: "neutral" }, expired: { mine: "Prazo encerrado", team: "Prazo encerrado", tone: "neutral" },
  withdrawn: { mine: "Cancelada", team: "Lojista desistiu", tone: "neutral" },
} as const;
export type OfferSituation = keyof typeof OFFERS;
/** O lojista já pode fechar o pedido. */
export const isAnswered = (s: string | null) => s === "accepted" || s === "counter";
export const isLive = (s: string | null) => s === "open" || isAnswered(s);
export const OFFER_DAYS = [1, 2, 3, 7] as const;

const plain = (s: string) => s.replace(/\u00a0/g, " ");
/** "30 pares a R$ 12,00 cada"; "2,5 kg a R$ 12,00 por kg" */
export const offerText = (quantity: number, unit: string, price: number) => `${formatQty(quantity, unit)} a ${formatBRL(price)} ${isFractional(unit) ? `por ${unitLabel(unit)}` : "cada"}`;
/** Quanto falta para a resposta perder a validade. */
export function deadlineText(at: string | null, now = Date.now()): string {
  const hours = (Date.parse(at ?? "") - now) / 3_600_000;
  if (Number.isNaN(hours) || hours <= 0) return "Prazo encerrado";
  if (hours < 1) return "Vale por menos de 1 hora";
  return hours < 48 ? `Vale por mais ${Math.floor(hours)} ${Math.floor(hours) === 1 ? "hora" : "horas"}` : `Vale por mais ${Math.floor(hours / 24)} dias`;
}
export const belowStore = (list: number, price: number) => {
  const d = discountOf(list, price);
  return d > 0 ? `${d.toLocaleString("pt-BR", { maximumFractionDigits: 1 })}% abaixo da loja` : "";
};

export type OfferNews = {
  situation: string; contact: string | null; product: string; unit: string; quantity: number; price: number;
  answerQuantity: number | null; answerPrice: number | null; note: string | null; deadline: string | null; url: string;
};
/** Mensagem pronta para avisar o lojista. Quem confere e envia é a pessoa. */
export function offerMessage(o: OfferNews): string {
  const asked = offerText(o.quantity, o.unit, o.price), yes = o.situation === "accepted";
  const hello = `Olá${o.contact ? `, ${o.contact.split(" ")[0]}` : ""}!`;
  if (!isAnswered(o.situation)) return plain([`${hello} Sobre a sua oferta em *${o.product}* (${asked}): desta vez não conseguimos fechar nesse valor.`, ...(o.note ? ["", o.note] : [])].join("\n"));
  return plain([
    `${hello} ${yes ? "Sua oferta foi aceita!" : "Respondemos a sua oferta."}`, "", `*${o.product}*`, ...(yes ? [] : [`Você ofereceu: ${asked}`]),
    `${yes ? "Combinado" : "Conseguimos"}: ${offerText(o.answerQuantity!, o.unit, o.answerPrice!)}`, `*Total: ${formatBRL(o.answerQuantity! * o.answerPrice!)}* (mais o frete, se tiver)`,
    ...(o.note ? ["", o.note] : []), "", `${o.deadline}. Para fechar: ${o.url}`,
  ].join("\n"));
}
