import { parseMoney } from "../crm/leads";
import { parseQty } from "../products";
import { applyScenario, calculate, checkInput, SCENARIOS, type CalcInput, type CalcResult, type Field, type ScenarioChange, type ScenarioId } from "./calc";

/** Campos da calculadora e leitura do que foi digitado. Sem Zod: este arquivo vai para o celular. */
type Kind = "qty" | "money" | "pct" | "days";
export type CalcField = { key: Field; label: string; kind: Kind; optional?: boolean; hint?: string };
/** Em branco vale zero nos custos; em "optional", vale "não informado", e a conta avisa. */
export const CALC_FIELDS: { title: string; fields: CalcField[] }[] = [
  { title: "O essencial", fields: [
    { key: "quantity", label: "Quantidade", kind: "qty" },
    { key: "buyPrice", label: "Compra por unidade (R$)", kind: "money" },
    { key: "salePrice", label: "Venda por unidade (R$)", kind: "money" },
    { key: "turnoverDays", label: "Em quantos dias vende tudo", kind: "days", optional: true, hint: "Sua estimativa. Pode ficar em branco." }] },
  { title: "Custos da compra", fields: [
    { key: "freightIn", label: "Frete da compra, no total (R$)", kind: "money" },
    { key: "insurance", label: "Seguro, no total (R$)", kind: "money" },
    { key: "buyTaxPct", label: "Impostos da compra (%)", kind: "pct", optional: true, hint: "Só os que não voltam. Pergunte ao contador." },
    { key: "otherCosts", label: "Outros custos, no total (R$)", kind: "money" }] },
  { title: "Custos da venda", fields: [
    { key: "discountPct", label: "Desconto médio (%)", kind: "pct" },
    { key: "saleTaxPct", label: "Impostos sobre a venda (%)", kind: "pct", optional: true, hint: "Pergunte ao contador. Em branco: não informado." },
    { key: "feesPct", label: "Taxas da venda (%)", kind: "pct", hint: "Cartão, site e comissão do vendedor." },
    { key: "freightOut", label: "Entrega por unidade (R$)", kind: "money" }] },
  { title: "Perdas, custos fixos e metas", fields: [
    { key: "lossPct", label: "Perdas e quebras (%)", kind: "pct" },
    { key: "returnsPct", label: "Devoluções (%)", kind: "pct" },
    { key: "fixedCosts", label: "Custos fixos (R$)", kind: "money", hint: "Parte do aluguel, salários e anúncios." },
    { key: "targetMarginPct", label: "Margem desejada (%)", kind: "pct", optional: true, hint: "Mostra o preço que entrega essa margem." },
    { key: "commissionPct", label: "Remuneração da LIBARA (%)", kind: "pct", optional: true, hint: "Sobre o que o comprador paga pela mercadoria." }] },
];
const ALL = CALC_FIELDS.flatMap((g) => g.fields);
export const CHANGE_FIELDS: [keyof ScenarioChange, string][] = [
  ["price", "Preço de venda (%)"], ["turnover", "Prazo para vender (%)"], ["freight", "Fretes (%)"], ["returns", "Devoluções (soma)"], ["loss", "Perdas (soma)"], ["discount", "Desconto (soma)"],
];
/** Ponto de partida para a pessoa ajustar. Não são dados de mercado, e a tela diz isso. */
export const DEFAULT_CHANGES: Record<"low" | "high", ScenarioChange> = {
  low: { price: -10, turnover: 50, freight: 10, returns: 3, loss: 2, discount: 5 },
  high: { price: 5, turnover: -25, freight: 0, returns: 0, loss: 0, discount: 0 },
};
export type Raw = Record<string, string>;

const signed = (v: string) => {
  const t = v.trim().replace(/^[−–]/, "-"), n = parseQty(t.replace(/^[-+]/, ""));
  return n === null ? 0 : t.startsWith("-") ? -n : n;
};
/** Do que a pessoa digitou para números, com os erros por campo (os de cenário vêm como "low" e "high"). */
export function readCalc(raw: Raw): { input: CalcInput; changes: Record<"low" | "high", ScenarioChange>; errors: Record<string, string> } {
  const input = Object.fromEntries(ALL.map((f) => {
    const v = raw[f.key] ?? "", n = f.kind === "money" ? parseMoney(v) : parseQty(v);
    return [f.key, n ?? (f.optional ? null : 0)];
  })) as unknown as CalcInput;
  const changes = Object.fromEntries((["low", "high"] as const).map((s) => [s, Object.fromEntries(CHANGE_FIELDS.map(([k]) => [k, signed(raw[`${s}.${k}`] ?? "")]))])) as Record<"low" | "high", ScenarioChange>;
  const errors: Record<string, string> = { ...checkInput(input) };
  if (!errors.quantity && input.quantity > 99_999_999) errors.quantity = "Quantidade grande demais";
  for (const k of ["buyPrice", "salePrice", "freightIn", "insurance", "otherCosts", "freightOut", "fixedCosts"] as const) if (!errors[k] && input[k] > 999_999_999) errors[k] = "Valor grande demais";
  if (!errors.turnoverDays && (input.turnoverDays ?? 1) > 3650) errors.turnoverDays = "Use até 3.650 dias";
  if (!Object.keys(errors).length) for (const s of ["low", "high"] as const) {
    if (Object.values(changes[s]).some(Number.isNaN)) errors[s] = "Há um número inválido. Exemplo: -10";
    else if (Object.keys(checkInput(applyScenario(input, changes[s]))).length) errors[s] = "Com estas mudanças, a conta fica impossível. Use valores menores.";
  }
  return { input, changes, errors };
}
export type Results = Record<ScenarioId, CalcResult>;
export function runScenarios(input: CalcInput, changes: Record<"low" | "high", ScenarioChange>): Results {
  return Object.fromEntries(SCENARIOS.map(([id]) => [id, calculate(id === "base" ? input : applyScenario(input, changes[id]))])) as Results;
}
/** Só os campos conhecidos vão para o banco, do jeito que foram digitados. */
export function cleanRaw(raw: Raw): Raw {
  const names = [...ALL.map((f) => f.key as string), ...CHANGE_FIELDS.flatMap(([k]) => [`low.${k}`, `high.${k}`])];
  return Object.fromEntries(names.map((n) => [n, String(raw[n] ?? "").trim().slice(0, 30)]));
}
