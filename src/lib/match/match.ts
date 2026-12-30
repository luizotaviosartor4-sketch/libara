import { CONDITIONS, type Condition } from "../lots";
import { placeBlocked, type ResalePlaces } from "../resale";
import { plural, scale } from "./score";

/**
 * Combinação lote × loja. Primeiro o que impede o negócio, depois a aderência (0 a 100).
 * Aderência é o quanto o lote bate com o que a loja disse que procura: não é chance de fechar.
 */
export const CHANNELS = { store: "Loja física", site: "Site próprio", marketplace: "Marketplace", social: "Redes sociais e WhatsApp", wholesale: "Revende no atacado" } as const;
export type Channel = keyof typeof CHANNELS;

export type Needs = { category_ids: string[]; conditions: string[]; states: string[]; budget: number | null; min_quantity: number | null; /** onde vende e onde fica */ channels: string[]; city: string | null; state: string | null };
export type Buyer = Needs & { target_margin_pct: number | null; max_turnover_days: number | null; freight: string | null; payment_terms: string | null };
export type Offer = ResalePlaces & {
  /** A categoria do lote e as que estão acima dela. */
  categoryPath: string[];
  quantity: number | null; asking_price: number | null; min_order_qty: number | null; condition: string | null; state: string | null;
  freight: string | null; payment_terms: string | null; restrictions: string | null; blocked_channels: string[]; resale_rule: string | null; evidence: string;
  contributionPct: number | null; turnoverDays: number | null;
};
const money = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const pct = (v: number) => `${v.toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%`;

/** Regras eliminatórias. Vazio = pode oferecer. O que não foi informado não elimina: vira "a confirmar". */
export function blocks(o: Offer, b: Needs): string[] {
  const out: string[] = [];
  if (b.category_ids.length && o.categoryPath.length && !o.categoryPath.some((c) => b.category_ids.includes(c))) out.push("Não compra esta categoria");
  if (b.conditions.length && o.condition && !b.conditions.includes(o.condition)) out.push(`Não aceita “${CONDITIONS[o.condition as Condition].toLowerCase()}”`);
  if (b.states.length && o.state && !b.states.includes(o.state)) out.push(`Não compra de ${o.state}`);
  if (b.min_quantity !== null && o.quantity !== null && o.quantity < b.min_quantity) out.push(`Precisa de pelo menos ${b.min_quantity.toLocaleString("pt-BR")} unidades`);
  const min = minimumCost(o);
  if (b.budget !== null && min !== null && min > b.budget) out.push(`O pedido mínimo custa ${money(min)}, e a loja investe até ${money(b.budget)}`);
  if (placeBlocked(o, b.city, b.state)) out.push(`O fornecedor não permite vender em ${[b.city, b.state].filter(Boolean).join("/")}`);
  if (b.channels.length && b.channels.every((c) => o.blocked_channels.includes(c))) out.push("O fornecedor não permite revender onde ela vende");
  return out;
}
const minimumCost = (o: Offer) => (o.min_order_qty !== null && o.asking_price !== null ? o.min_order_qty * o.asking_price : null);
/** Procura o tipo de mercadoria e nada impede: é o que conta como loja interessada. */
export const wants = (o: Offer, b: Needs) => b.category_ids.some((c) => o.categoryPath.includes(c)) && !blocks(o, b).length;

export type Match = { blocked: string[]; fit: number | null; coverage: number; good: string[]; hard: string[]; check: string[] };

const WEIGHTS = { category: 30, budget: 20, margin: 20, turnover: 10, freight: 10, place: 10 } as const;
const MIN_COVERAGE = 50;

export function matchBuyer(o: Offer, b: Buyer): Match {
  const blocked = blocks(o, b), good: string[] = [], hard: string[] = [], check: string[] = [];
  let sum = 0, known = 0;
  /** Nota da preferência e onde ela aparece na explicação: 70 ou mais ajuda, menos que 50 dificulta. */
  const add = (key: keyof typeof WEIGHTS, value: number, text: string) => { known += WEIGHTS[key]; sum += WEIGHTS[key] * value; if (value >= 70) good.push(text); else if (value < 50) hard.push(text); };

  if (!o.categoryPath.length) check.push("A categoria do lote");
  else if (!b.category_ids.length) check.push("Se a loja vende esta categoria");
  else if (o.categoryPath.some((c) => b.category_ids.includes(c))) add("category", 100, "Procura esta categoria");

  const min = minimumCost(o);
  if (b.budget === null) check.push("Quanto a loja pode investir");
  else if (min === null) check.push("O pedido mínimo do lote");
  else add("budget", scale(min / b.budget, 1.3, 0.5), min <= b.budget * 0.75 ? `O pedido mínimo (${money(min)}) cabe no que ela investe` : `O pedido mínimo (${money(min)}) usa quase tudo o que ela investe`);

  if (b.target_margin_pct !== null && o.contributionPct !== null)
    add("margin", o.contributionPct >= b.target_margin_pct ? 100 : scale(o.contributionPct, 0, b.target_margin_pct) * 0.7, o.contributionPct >= b.target_margin_pct ? `A sobra simulada (${pct(o.contributionPct)}) atinge os ${pct(b.target_margin_pct)} que ela quer` : `A sobra simulada (${pct(o.contributionPct)}) fica abaixo dos ${pct(b.target_margin_pct)} que ela quer`);
  else check.push(b.target_margin_pct === null ? "A margem que a loja quer" : "A sobra por venda: falta simulação do lote");

  if (b.max_turnover_days !== null && o.turnoverDays !== null)
    add("turnover", o.turnoverDays <= b.max_turnover_days ? 100 : scale(o.turnoverDays, b.max_turnover_days * 2, b.max_turnover_days) * 0.7, o.turnoverDays <= b.max_turnover_days ? "Vende dentro do prazo que ela espera" : `Demora mais que os ${plural(b.max_turnover_days, "dia", "dias")} que ela espera`);
  else check.push(b.max_turnover_days === null ? "Em quanto tempo a loja quer vender" : "O prazo de venda: falta na simulação do lote");

  if (b.freight === null || o.freight === null) check.push(b.freight === null ? "Se a loja aceita pagar o frete" : "Quem paga o frete do lote");
  else if (b.freight === "any") add("freight", 100, "Aceita pagar o frete");
  else add("freight", o.freight === "supplier" ? 100 : o.freight === "negotiable" ? 50 : 0, o.freight === "supplier" ? "O frete é por conta do fornecedor, como ela quer" : "Quer frete incluso, e o deste lote é por conta do comprador");
  if (b.freight === "supplier" && o.freight === "negotiable") check.push("O frete: a loja quer incluso, e o do lote é a combinar");

  if (!b.state || !o.state) check.push(b.state ? "Onde está o lote" : "O estado da loja");
  else add("place", b.state === o.state ? 100 : 30, b.state === o.state ? `Loja e lote estão em ${o.state}` : `O lote está em ${o.state}, e a loja, em ${b.state}`);

  if (o.evidence !== "confirmed") check.push("Se o estoque existe: ainda não foi confirmado");
  const limits = [o.resale_rule, o.restrictions].filter(Boolean).join(" ").replace(/\.$/, "");
  if (limits) check.push(`As restrições do lote: ${limits}${b.channels.length ? `. A loja vende em: ${b.channels.map((c) => CHANNELS[c as Channel]?.toLowerCase()).filter(Boolean).join(", ")}` : ""}`);
  const pay = [b.payment_terms && `a loja quer “${b.payment_terms}”`, o.payment_terms && `o lote oferece “${o.payment_terms}”`].filter(Boolean);
  if (pay.length) check.push(`O pagamento: ${pay.join(", e ")}`);

  return { blocked, fit: !blocked.length && known >= MIN_COVERAGE ? Math.round(sum / known) : null, coverage: known, good, hard, check };
}

/** Melhores primeiro: aderência, depois quem tem mais dados. Sem nota e impedidos vão para o fim. */
export function byFit(a: Match, b: Match): number {
  return Number(a.blocked.length > 0) - Number(b.blocked.length > 0) || (b.fit ?? -1) - (a.fit ?? -1) || b.coverage - a.coverage;
}
