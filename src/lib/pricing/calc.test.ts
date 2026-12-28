import assert from "node:assert/strict";
import { test } from "node:test";
import { applyScenario, calculate, checkInput, discountSensitivity, NO_CHANGE, split, warnings, type CalcInput } from "./calc";

const base: CalcInput = {
  quantity: 100, buyPrice: 10, freightIn: 100, insurance: 50, buyTaxPct: 5, otherCosts: 0,
  salePrice: 25, discountPct: 0, saleTaxPct: 10, feesPct: 2, freightOut: 1, returnsPct: 0, lossPct: 0,
  fixedCosts: 200, turnoverDays: 50, targetMarginPct: 30, commissionPct: null,
};
const near = (a: number | null, b: number, msg?: string) => assert.ok(a !== null && Math.abs(a - b) < 1e-6, `${msg ?? ""} ${a} ≠ ${b}`);

test("conta conferida à mão", () => {
  const r = calculate(base);
  near(r.unitCost, 12, "custo: 10 + 5% + 1,50 de frete e seguro");
  near(r.lotCost, 1200);
  near(r.markup, 25 / 12); near(r.markupPct, (13 / 12) * 100);
  near(r.revenue, 2500);
  near(r.grossMarginPct, 52, "(2500 − 1200) ÷ 2500");
  near(r.variableCosts, 400, "12% de 2500 + 100 de entrega");
  near(r.contribution, 900); near(r.contributionUnit, 9); near(r.contributionPct, 36);
  near(r.operatingResult, 700);
  near(r.investment, 1400); near(r.roiPct, 50);
  assert.equal(r.breakEvenUnits, 23, "200 ÷ 9 = 22,2");
  near(r.paybackDays, (1400 / 2100) * 50);
  near(r.targetPrice, 13 / 0.58, "(12 + 1) ÷ [1 − (12% + 30%)]");
});

test("no preço-alvo, a margem de contribuição é exatamente a desejada, mesmo com desconto, perda e devolução", () => {
  for (const over of [{}, { discountPct: 12 }, { lossPct: 8, returnsPct: 5 }, { discountPct: 7, lossPct: 3, returnsPct: 11, saleTaxPct: null, targetMarginPct: 0 }]) {
    const i = { ...base, ...over }, price = calculate(i).targetPrice!;
    near(calculate({ ...i, salePrice: price }).contributionPct, i.targetMarginPct!, JSON.stringify(over));
  }
});

test("perda e devolução: o custo do lote inteiro continua na conta", () => {
  const r = calculate({ ...base, lossPct: 10, returnsPct: 10 });
  near(r.soldUnits, 81); near(r.lotCost, 1200); near(r.revenue, 2025);
  near(r.variableCosts, 243 + 90, "entrega é paga nas 90 enviadas");
});

test("no ponto de equilíbrio o resultado deixa de ser negativo", () => {
  const r = calculate(base);
  assert.ok(r.breakEvenUnits! * r.contributionUnit! >= base.fixedCosts && (r.breakEvenUnits! - 1) * r.contributionUnit! < base.fixedCosts);
  assert.equal(calculate({ ...base, fixedCosts: 0 }).breakEvenUnits, 0);
  assert.equal(calculate({ ...base, fixedCosts: 90 }).breakEvenUnits, 10, "divisão exata não sobe uma unidade");
});

test("contribuição zero ou negativa: sem ponto de equilíbrio, sem prazo de retorno, com aviso", () => {
  const i = { ...base, salePrice: 11 }, r = calculate(i);
  assert.ok(r.contribution < 0 && r.breakEvenUnits === null && r.paybackDays === null);
  assert.ok(warnings(i, r).some((w) => w.includes("prejuízo")));
});

test("paga-se no prazo só quando o resultado não é negativo", () => {
  for (const salePrice of [12, 15, 17, 17.05, 18, 25]) {
    const r = calculate({ ...base, salePrice });
    assert.equal(r.paybackDays !== null, r.operatingResult >= -1e-9, String(salePrice));
  }
  assert.equal(calculate({ ...base, turnoverDays: null }).paybackDays, null);
});

test("margem impossível não gera preço", () => {
  const i = { ...base, targetMarginPct: 88 }, r = calculate(i);
  assert.equal(r.targetPrice, null);
  assert.ok(warnings(i, r).some((w) => w.includes("não existe preço")));
  assert.equal(calculate({ ...base, targetMarginPct: null }).targetPrice, null);
});

test("entradas inválidas: zero, negativo, vazio e percentual impossível", () => {
  assert.deepEqual(checkInput(base), {});
  assert.deepEqual(Object.keys(checkInput({ ...base, quantity: 0, buyPrice: 0, salePrice: 0, turnoverDays: 0 })).sort(), ["buyPrice", "quantity", "salePrice", "turnoverDays"]);
  assert.equal(checkInput({ ...base, buyPrice: -1 }).buyPrice, "Não pode ser negativo");
  assert.equal(checkInput({ ...base, salePrice: NaN }).salePrice, "Número inválido");
  assert.ok(checkInput({ ...base, returnsPct: 100 }).returnsPct && checkInput({ ...base, discountPct: 100 }).discountPct);
  assert.ok(checkInput({ ...base, saleTaxPct: 60, feesPct: 40 }).feesPct);
  assert.deepEqual(checkInput({ ...base, buyTaxPct: null, saleTaxPct: null, turnoverDays: null, targetMarginPct: null }), {});
});

test("imposto não informado calcula sem ele e avisa", () => {
  const i = { ...base, saleTaxPct: null, buyTaxPct: null }, r = calculate(i);
  near(r.unitCost, 11.5);
  assert.equal(warnings(i, r).filter((w) => w.includes("não informados")).length, 2);
  assert.deepEqual(warnings(base, calculate(base)), []);
});

test("cenários: diferença para o base", () => {
  const low = applyScenario({ ...base, returnsPct: 2 }, { price: -10, turnover: 50, freight: 20, returns: 5, loss: 2, discount: -3 });
  near(low.salePrice, 22.5); near(low.turnoverDays, 75); near(low.freightIn, 120); near(low.freightOut, 1.2); near(low.returnsPct, 7);
  assert.equal(low.discountPct, 0, "não fica abaixo de zero");
  assert.ok(calculate(low).operatingResult < calculate(base).operatingResult);
  assert.deepEqual(applyScenario(base, NO_CHANGE), base);
  assert.equal(applyScenario({ ...base, turnoverDays: null }, { ...NO_CHANGE, turnover: 50 }).turnoverDays, null);
  assert.ok(checkInput(applyScenario(base, { ...NO_CHANGE, price: -100 })).salePrice, "cenário impossível é recusado");
  assert.ok(checkInput(applyScenario(base, { ...NO_CHANGE, loss: 100 })).lossPct);
});

test("desconto a mais só piora", () => {
  const rows = discountSensitivity(base);
  near(rows[0]!.contribution, 900);
  near(rows[2]!.price, 22.5);
  for (let k = 1; k < rows.length; k++) assert.ok(rows[k]!.contribution < rows[k - 1]!.contribution);
});

test("comprador, LIBARA e fornecedor: as partes somam o que foi pago", () => {
  assert.deepEqual(split(base), { paid: 1000, libara: null, supplier: 1000, supplierUnit: 10, belowMin: false });
  const s = split({ ...base, commissionPct: 8 }, 9.5);
  near(s.libara, 80); near(s.supplier + s.libara!, s.paid); near(s.supplierUnit, 9.2);
  assert.equal(s.belowMin, true, "fornecedor receberia menos do que o mínimo dele");
  assert.equal(split({ ...base, commissionPct: 5 }, 9.5).belowMin, false);
});
