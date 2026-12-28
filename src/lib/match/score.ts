import type { Reference } from "./prices";

/**
 * Nota da oportunidade, de 0 a 100. Regras fixas e explicadas, sem IA.
 * As escalas abaixo (de quanto a quanto vale 0 a 100) são premissas do projeto para teste interno:
 * não foram validadas com vendas reais e devem ser revistas quando houver histórico.
 */
export const FACTORS = {
  contribution: { label: "Sobra por venda", hint: "Quanto sobra de cada venda, na simulação salva." },
  price: { label: "Preço contra o mercado", hint: "Preço pedido comparado aos preços anotados." },
  demand: { label: "Lojas interessadas", hint: "Quantas lojas procuram este tipo de mercadoria." },
  turnover: { label: "Rapidez para vender", hint: "Prazo de venda estimado na simulação." },
  quality: { label: "Comprovação do lote", hint: "Estoque confirmado, fotos, documentos e identificação." },
  logistics: { label: "Entrega e condições", hint: "Frete, prazo, pedido mínimo e pagamento." },
} as const;
export type Factor = keyof typeof FACTORS;
export type Weights = Record<Factor, number>;
export const DEFAULT_WEIGHTS: Weights = { contribution: 25, price: 20, demand: 20, turnover: 15, quality: 10, logistics: 10 };
/** Sem estes dois, a nota seria chute. */
const ESSENTIAL: Factor[] = ["contribution", "price"];
const MIN_COVERAGE = 60;

export type ScoreInput = {
  quantity: number | null; asking_price: number | null; min_order_qty: number | null; condition: string | null;
  evidence: string; description: string | null; brand: string | null; gtin: string | null; photos: number; documents: number;
  freight: string | null; payment_terms: string | null; available_until: string | null; expires_on: string | null;
  blockers: string[]; today: string;
  simulation: { contributionPct: number | null; turnoverDays: number | null; taxesMissing: boolean } | null;
  consumer: Reference | null; reseller: Reference | null;
  /** Lojas que passam nas regras deste lote; nulo quando nenhuma loja tem perfil. */
  interested: number | null;
};
export type FactorResult = { factor: Factor; weight: number; value: number | null; why: string };
export type Band = "priority" | "good" | "review" | "low";
export const BANDS: Record<Band, { label: string; tone: "green" | "blue" | "amber" | "neutral" }> = {
  priority: { label: "Prioritária", tone: "green" }, good: { label: "Interessante", tone: "blue" }, review: { label: "Exige análise", tone: "amber" }, low: { label: "Baixa prioridade", tone: "neutral" },
};
export type Score = { score: number | null; band: Band | null; coverage: number; factors: FactorResult[]; alerts: string[]; missing: string[]; cautions: string[] };

/** 0 em "from", 100 em "to", reto entre os dois. Serve também quando menor é melhor. */
export const scale = (v: number, from: number, to: number) => Math.max(0, Math.min(100, ((v - from) / (to - from)) * 100));
const num = (v: number, digits = 0) => v.toLocaleString("pt-BR", { maximumFractionDigits: digits });
const days = (from: string, to: string) => Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000);
export const plural = (n: number, one: string, many: string) => `${num(n)} ${n === 1 ? one : many}`;

export function scoreLot(i: ScoreInput, weights: Weights = DEFAULT_WEIGHTS): Score {
  const sim = i.simulation, alerts = i.blockers.map((b) => `${b}.`), cautions: string[] = [];
  if (sim?.contributionPct != null && sim.contributionPct <= 0) alerts.push("Na simulação, cada venda dá prejuízo.");
  const left = i.expires_on ? days(i.today, i.expires_on) : null;
  if (left !== null && left > 0 && sim?.turnoverDays && left < sim.turnoverDays) alerts.push(`Vence em ${plural(left, "dia", "dias")}, antes dos ${num(sim.turnoverDays)} dias estimados para vender.`);
  if (sim?.taxesMissing) cautions.push("A simulação não tem os impostos: a sobra real tende a ser menor.");
  if (!i.reseller?.reliable && i.consumer?.reliable) cautions.push("Sem preços de atacado suficientes: a comparação usa o preço ao consumidor.");

  const values: Record<Factor, [number | null, string]> = {
    contribution: !sim || sim.contributionPct === null ? [null, "Falta uma simulação salva com o preço atual"]
      : [scale(sim.contributionPct, 0, 40), `Sobram ${num(sim.contributionPct, 1)}% de cada venda. Nota máxima a partir de 40%`],
    price: priceFactor(i),
    demand: i.interested === null ? [null, "Nenhuma loja tem o perfil de compra preenchido"]
      : [scale(i.interested, 0, 5), `${i.interested ? plural(i.interested, "loja combina", "lojas combinam") : "Nenhuma loja combina"} hoje. Nota máxima com 5`],
    turnover: !sim?.turnoverDays ? [null, "Falta o prazo de venda na simulação"]
      : [scale(sim.turnoverDays, 180, 30), `${num(sim.turnoverDays)} dias para vender tudo, pela sua estimativa. Nota máxima até 30 dias`],
    quality: quality(i),
    logistics: logistics(i),
  };
  const factors = (Object.keys(FACTORS) as Factor[]).map((factor): FactorResult => ({ factor, weight: weights[factor], value: values[factor][0], why: values[factor][1] }));
  const total = factors.reduce((s, f) => s + f.weight, 0), known = factors.filter((f) => f.value !== null && f.weight > 0);
  const sum = known.reduce((s, f) => s + f.weight, 0), coverage = total ? (sum / total) * 100 : 0;
  const missing = factors.filter((f) => f.value === null && f.weight > 0).map((f) => f.why);
  const enough = sum > 0 && coverage >= MIN_COVERAGE && !factors.some((f) => ESSENTIAL.includes(f.factor) && f.weight > 0 && f.value === null);
  const score = enough && !alerts.length ? Math.round(known.reduce((s, f) => s + f.value! * f.weight, 0) / sum) : null;
  return { score, band: score === null ? null : bandOf(score), coverage: Math.round(coverage), factors, alerts, missing, cautions };
}
export const bandOf = (score: number): Band => (score >= 80 ? "priority" : score >= 60 ? "good" : score >= 40 ? "review" : "low");

function priceFactor(i: ScoreInput): [number | null, string] {
  if (!i.asking_price) return [null, "Falta o preço pedido"];
  const ref = i.reseller?.reliable ? i.reseller : i.consumer?.reliable ? i.consumer : null;
  if (!ref) return [null, "Sem referência confiável: anote o preço em 3 vendedores"];
  const below = (1 - i.asking_price / ref.median) * 100, wholesale = ref === i.reseller;
  const text = `${Math.abs(below) < 0.5 ? "Igual ao" : `${num(Math.abs(below))}% ${below > 0 ? "abaixo" : "acima"} do`} preço do meio ${wholesale ? "no atacado" : "ao consumidor"}. Nota máxima com ${wholesale ? 30 : 60}% abaixo`;
  return [wholesale ? scale(below, -10, 30) : scale(below, 0, 60), text];
}
function quality(i: ScoreInput): [number, string] {
  const parts: [number, string][] = [
    [i.evidence === "confirmed" ? 40 : i.evidence === "possible" ? 15 : 0, i.evidence === "confirmed" ? "estoque confirmado" : "confirmar o estoque"],
    [i.photos ? 20 : 0, i.photos ? "tem foto" : "falta foto"],
    [i.documents ? 20 : 0, i.documents ? "tem documento" : "falta documento"],
    [(i.description ? 10 : 0) + (i.brand || i.gtin ? 10 : 0), i.description && (i.brand || i.gtin) ? "bem identificado" : "falta descrição, marca ou código de barras"],
  ];
  return [parts.reduce((s, [v]) => s + v, 0), sentence(parts.map(([, t]) => t))];
}
function logistics(i: ScoreInput): [number | null, string] {
  if (!i.freight) return [null, "Falta informar o frete"];
  const left = i.available_until ? days(i.today, i.available_until) : null;
  const share = i.min_order_qty && i.quantity ? (i.min_order_qty / i.quantity) * 100 : null;
  const parts: [number, string][] = [
    [i.freight === "supplier" ? 40 : i.freight === "negotiable" ? 20 : 0, i.freight === "supplier" ? "frete por conta do fornecedor" : i.freight === "negotiable" ? "frete a combinar" : "frete por conta do comprador"],
    [left === null ? 0 : scale(left, 0, 30) * 0.2, left === null ? "sem data limite informada" : left < 0 ? "prazo já passou" : `disponível por mais ${plural(left, "dia", "dias")}`],
    [share === null ? 0 : share <= 25 ? 20 : share <= 60 ? 10 : 0, share === null ? "sem pedido mínimo informado" : `pedido mínimo de ${num(Math.max(share, 1))}% do lote`],
    [i.payment_terms ? 20 : 0, i.payment_terms ? "pagamento informado" : "sem condição de pagamento"],
  ];
  return [parts.reduce((s, [v]) => s + v, 0), sentence(parts.map(([, t]) => t))];
}
const sentence = (parts: string[]) => parts.join(", ").replace(/^./, (c) => c.toUpperCase());

/** Pesos vindos do banco: qualquer coisa estranha volta para o padrão. */
export function readWeights(value: unknown): Weights {
  const v = (value ?? {}) as Partial<Record<Factor, unknown>>, keys = Object.keys(DEFAULT_WEIGHTS) as Factor[];
  const ok = keys.every((k) => typeof v[k] === "number" && v[k] >= 0 && v[k] <= 100) && keys.reduce((s, k) => s + (v[k] as number), 0) === 100;
  return ok ? (Object.fromEntries(keys.map((k) => [k, v[k]])) as Weights) : DEFAULT_WEIGHTS;
}
