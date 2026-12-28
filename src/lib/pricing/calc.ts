/**
 * Calculadora de precificação e retorno. Puro cálculo: sem tela, sem banco, sem arredondar no meio.
 * Tudo em R$. Percentuais entram como 12 (= 12%).
 *
 * Premissas do modelo (aparecem na tela, em "Como a conta é feita"):
 * - Unidade perdida ou devolvida não volta para a venda, mas o custo dela entra na conta.
 * - Impostos sobre a venda, taxas e descontos são percentuais do mesmo valor: o preço praticado.
 * - A venda acontece no mesmo ritmo todos os dias, até o fim do prazo de giro.
 *
 * Ao mudar uma fórmula, aumente CALC_VERSION: as simulações salvas guardam a versão que usaram.
 */
export const CALC_VERSION = 1;

export type CalcInput = {
  /** Compra */
  quantity: number;
  buyPrice: number;
  freightIn: number; // R$ no lote inteiro
  insurance: number; // R$ no lote inteiro
  buyTaxPct: number | null; // impostos não recuperáveis sobre a compra; nulo = não informado
  otherCosts: number; // R$ no lote inteiro
  /** Venda */
  salePrice: number;
  discountPct: number;
  saleTaxPct: number | null; // nulo = não informado
  feesPct: number;
  freightOut: number; // R$ por unidade enviada
  returnsPct: number;
  lossPct: number;
  fixedCosts: number; // R$ da operação
  turnoverDays: number | null;
  targetMarginPct: number | null;
  /** Remuneração da LIBARA, em % do que o comprador paga pela mercadoria; nulo = não definida */
  commissionPct: number | null;
};
export type Field = keyof CalcInput;

export type CalcResult = {
  unitCost: number;
  lotCost: number;
  effectivePrice: number;
  soldUnits: number;
  revenue: number;
  variableCosts: number;
  markup: number | null;
  markupPct: number | null;
  grossProfit: number;
  grossMarginPct: number | null;
  contribution: number;
  contributionUnit: number | null;
  contributionPct: number | null;
  operatingResult: number;
  investment: number;
  roiPct: number | null;
  /** Unidades; nulo quando cada venda não deixa sobra. */
  breakEvenUnits: number | null;
  /** Dias; nulo quando não se paga no prazo ou o prazo não foi informado. */
  paybackDays: number | null;
  /** Preço de tabela que entrega a margem desejada, já contando o desconto. */
  targetPrice: number | null;
};

const PERCENTS: Field[] = ["buyTaxPct", "discountPct", "saleTaxPct", "feesPct", "returnsPct", "lossPct", "targetMarginPct", "commissionPct"];
const LABEL: Partial<Record<Field, string>> = { discountPct: "O desconto", returnsPct: "As devoluções", lossPct: "As perdas", commissionPct: "A remuneração", targetMarginPct: "A margem desejada" };

/** Erros por campo. Vazio = pode calcular. */
export function checkInput(i: CalcInput): Partial<Record<Field, string>> {
  const e: Partial<Record<Field, string>> = {};
  for (const [k, v] of Object.entries(i) as [Field, number | null][]) {
    if (v === null) continue;
    if (!Number.isFinite(v)) e[k] = "Número inválido";
    else if (v < 0) e[k] = "Não pode ser negativo";
    else if (PERCENTS.includes(k) && k !== "buyTaxPct" && v >= 100) e[k] = `${LABEL[k] ?? "O percentual"} precisa ser menor que 100%`;
  }
  if (!e.quantity && i.quantity <= 0) e.quantity = "Informe a quantidade";
  if (!e.buyPrice && i.buyPrice <= 0) e.buyPrice = "Informe o preço de compra";
  if (!e.salePrice && i.salePrice <= 0) e.salePrice = "Informe o preço de venda";
  if (!e.turnoverDays && i.turnoverDays !== null && i.turnoverDays <= 0) e.turnoverDays = "Informe pelo menos 1 dia";
  if (!e.saleTaxPct && !e.feesPct && (i.saleTaxPct ?? 0) + i.feesPct >= 100) e.feesPct = "Impostos e taxas somam 100% ou mais";
  return e;
}

const pct = (part: number, whole: number) => (whole > 0 ? (part / whole) * 100 : null);

export function calculate(i: CalcInput): CalcResult {
  const unitCost = i.buyPrice * (1 + (i.buyTaxPct ?? 0) / 100) + (i.freightIn + i.insurance + i.otherCosts) / i.quantity;
  const lotCost = unitCost * i.quantity;
  const effectivePrice = i.salePrice * (1 - i.discountPct / 100);
  const shipped = i.quantity * (1 - i.lossPct / 100);
  const soldUnits = shipped * (1 - i.returnsPct / 100);
  const revenue = effectivePrice * soldUnits;
  const onPrice = ((i.saleTaxPct ?? 0) + i.feesPct) / 100;
  const delivery = i.freightOut * shipped;
  const variableCosts = revenue * onPrice + delivery;

  const grossProfit = revenue - lotCost;
  const contribution = grossProfit - variableCosts;
  const contributionUnit = soldUnits > 0 ? contribution / soldUnits : null;
  const operatingResult = contribution - i.fixedCosts;
  const investment = lotCost + i.fixedCosts;
  const breakEvenUnits = contributionUnit !== null && contributionUnit > 0 ? Math.max(0, Math.ceil(i.fixedCosts / contributionUnit - 1e-9)) : null;

  // Entra por dia: receita menos o que sai junto com a venda. Paga-se quando isso cobre o investimento.
  const inflow = revenue - variableCosts;
  const payback = i.turnoverDays && inflow > 0 ? (investment / inflow) * i.turnoverDays : null;

  // Custo por unidade vendida ÷ [1 − (impostos + taxas + margem)]: todos sobre o preço praticado.
  const room = 1 - onPrice - (i.targetMarginPct ?? 0) / 100;
  const targetPrice = i.targetMarginPct !== null && soldUnits > 0 && room > 0
    ? (lotCost + delivery) / soldUnits / room / (1 - i.discountPct / 100) : null;

  return {
    unitCost, lotCost, effectivePrice, soldUnits, revenue, variableCosts,
    markup: unitCost > 0 ? effectivePrice / unitCost : null,
    markupPct: unitCost > 0 ? ((effectivePrice - unitCost) / unitCost) * 100 : null,
    grossProfit, grossMarginPct: pct(grossProfit, revenue),
    contribution, contributionUnit, contributionPct: pct(contribution, revenue),
    operatingResult, investment, roiPct: pct(operatingResult, investment),
    breakEvenUnits,
    paybackDays: payback !== null && i.turnoverDays && payback <= i.turnoverDays + 1e-9 ? payback : null,
    targetPrice,
  };
}

/** Quem fica com o quê do valor pago pela mercadoria (sem frete e impostos). */
export function split(i: Pick<CalcInput, "quantity" | "buyPrice" | "commissionPct">, minPrice: number | null = null) {
  const paid = i.buyPrice * i.quantity;
  const libara = i.commissionPct === null ? null : paid * (i.commissionPct / 100);
  const supplier = paid - (libara ?? 0), supplierUnit = supplier / i.quantity;
  return { paid, libara, supplier, supplierUnit, belowMin: minPrice !== null && supplierUnit < minPrice - 1e-9 };
}

/* ------------------------------------------------------------------ Cenários */

/** Diferença para o cenário base; 0 = igual. Preço, giro e frete variam em %; devoluções, perdas e desconto somam pontos. */
export type ScenarioChange = { price: number; turnover: number; freight: number; returns: number; loss: number; discount: number };
export const SCENARIOS = [["low", "Conservador"], ["base", "Base"], ["high", "Otimista"]] as const;
export type ScenarioId = (typeof SCENARIOS)[number][0];
export const NO_CHANGE: ScenarioChange = { price: 0, turnover: 0, freight: 0, returns: 0, loss: 0, discount: 0 };

/** O resultado ainda precisa passar por checkInput: a soma pode ter ficado impossível. */
export function applyScenario(i: CalcInput, c: ScenarioChange): CalcInput {
  const by = (v: number, change: number) => v * (1 + change / 100);
  const plus = (v: number, points: number) => Math.max(0, v + points);
  return {
    ...i, salePrice: by(i.salePrice, c.price), freightIn: by(i.freightIn, c.freight), freightOut: by(i.freightOut, c.freight),
    turnoverDays: i.turnoverDays === null ? null : by(i.turnoverDays, c.turnover),
    returnsPct: plus(i.returnsPct, c.returns), lossPct: plus(i.lossPct, c.loss), discountPct: plus(i.discountPct, c.discount),
  };
}

export const DISCOUNT_STEPS = [0, 5, 10, 15, 20, 30] as const;
/** E se eu precisar baixar o preço? Desconto a mais sobre o preço praticado. */
export function discountSensitivity(i: CalcInput) {
  return DISCOUNT_STEPS.map((extra) => {
    const r = calculate({ ...i, salePrice: i.salePrice * (1 - extra / 100) });
    return { extra, price: r.effectivePrice, contributionUnit: r.contributionUnit, contribution: r.contribution, operatingResult: r.operatingResult };
  });
}

/** O que a pessoa precisa saber antes de confiar no número. */
export function warnings(i: CalcInput, r: CalcResult): string[] {
  const out: string[] = [];
  if (i.saleTaxPct === null) out.push("Impostos sobre a venda não informados: o resultado real tende a ser menor.");
  if (i.buyTaxPct === null) out.push("Impostos da compra não informados: o custo real pode ser maior.");
  if (r.contributionUnit === null || r.contributionUnit <= 0) out.push("Cada venda dá prejuízo neste modelo. Com estes números, a compra não se paga.");
  else if (r.operatingResult < 0) out.push("As vendas deixam sobra, mas não cobrem os custos fixos.");
  if (i.turnoverDays === null) out.push("Prazo de giro não informado: sem ele, não dá para estimar em quantos dias a compra se paga.");
  if (i.targetMarginPct !== null && r.targetPrice === null) out.push("Impostos, taxas e margem desejada somam 100% ou mais: não existe preço que entregue essa margem.");
  return out;
}
