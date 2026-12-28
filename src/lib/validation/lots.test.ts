import assert from "node:assert/strict";
import { test } from "node:test";
import { describeChanges, LOT_MOVES, LOT_STATUS, movesFor, stockAge } from "../lots";
import { cleanRaw, readCalc, runScenarios } from "../pricing/form";
import { lotSchema } from "./lots";
import { fieldErrors } from "./schemas";

const blank = { supplier_id: "11111111-1111-4111-8111-111111111111", title: "Tênis", category_id: "", description: "", brand: "", sku: "", batch_code: "", gtin: "", quantity: "", min_order_qty: "", unit: "un",
  asking_price: "", min_price: "", condition: "", freight: "", freight_notes: "", payment_terms: "", city: "", state: "", stock_since: "", available_until: "", manufactured_on: "", expires_on: "",
  certification: "", warranty: "", restrictions: "", legal_issue: "", notes: "", evidence: "unverified" };
const errs = (over: object) => { const r = lotSchema.safeParse({ ...blank, ...over }); return r.success ? {} : fieldErrors(r.error); };

test("rascunho só pede fornecedor e nome", () => {
  assert.deepEqual(errs({}), {});
  assert.deepEqual(Object.keys(errs({ supplier_id: "", title: " " })).sort(), ["supplier_id", "title"]);
});
test("lote: limites entre os campos", () => {
  assert.ok(errs({ asking_price: "10", min_price: "10,01" }).min_price);
  assert.ok(errs({ quantity: "10", min_order_qty: "11" }).min_order_qty);
  assert.ok(errs({ quantity: "1,5" }).quantity);
  assert.deepEqual(errs({ quantity: "1,5", unit: "kg" }), {});
  assert.ok(errs({ quantity: "0" }).quantity && errs({ asking_price: "0" }).asking_price && errs({ gtin: "123" }).gtin);
  assert.ok(errs({ manufactured_on: "2026-02-01", expires_on: "2026-01-01" }).expires_on);
  assert.ok(errs({ available_until: "31/12/2026" }).available_until && errs({ condition: "x" }).condition);
});

test("botões conforme a situação e a permissão", () => {
  assert.deepEqual(movesFor("review", ["lots.read"]), []);
  assert.deepEqual(movesFor("review", ["lots.write"]).map((m) => m.to), ["draft", "closed"]);
  assert.deepEqual(movesFor("published", ["sales.write"]).map((m) => m.to), ["reserved"]);
  assert.deepEqual(movesFor("reserved", ["lots.write"]).map((m) => m.to), ["sold", "published", "closed"]);
  for (const s of Object.keys(LOT_STATUS) as (keyof typeof LOT_STATUS)[]) assert.ok(LOT_MOVES[s], s);
});

test("histórico em português", () => {
  assert.deepEqual(describeChanges({ asking_price: [10, 9.5], evidence: ["unverified", "confirmed"], description: [null, "x"], category_id: ["a", "b"], updated_at: [1, 2], available_until: [null, "2026-12-31"] })
    .map((t) => t.replace(/\u00a0/g, " ")), ["Preço pedido: de R$ 10,00 para R$ 9,50", "Comprovação: de Não verificado para Estoque confirmado", "Descrição: mudou", "Categoria: mudou", "Disponível até: de vazio para 31/12/2026"]);
});
test("tempo em estoque", () => {
  const now = new Date("2026-12-28T15:00:00Z");
  assert.equal(stockAge(null, now), null);
  assert.equal(stockAge("2027-01-10", now), null);
  assert.equal(stockAge("2026-12-08", now), "20 dias");
  assert.equal(stockAge("2026-06-01", now), "6 meses");
  assert.equal(stockAge("2024-06-01", now), "2 anos");
});

test("calculadora: em branco é zero nos custos e 'não informado' nos impostos", () => {
  const r = readCalc({ quantity: "1.000", buyPrice: "10,50", salePrice: "25", "low.price": "−10", "high.price": "+5" });
  assert.deepEqual(r.errors, {});
  assert.equal(r.input.quantity, 1000); assert.equal(r.input.buyPrice, 10.5); assert.equal(r.input.freightIn, 0);
  assert.equal(r.input.saleTaxPct, null); assert.equal(r.input.turnoverDays, null);
  assert.equal(r.changes.low.price, -10); assert.equal(r.changes.high.price, 5);
  const res = runScenarios(r.input, r.changes);
  assert.ok(res.low.revenue < res.base.revenue && res.base.revenue < res.high.revenue);
});
test("calculadora: erros por campo e por cenário", () => {
  assert.deepEqual(Object.keys(readCalc({}).errors).sort(), ["buyPrice", "quantity", "salePrice"]);
  const ok = { quantity: "10", buyPrice: "10", salePrice: "20" };
  assert.ok(readCalc({ ...ok, freightIn: "abc" }).errors.freightIn);
  assert.ok(readCalc({ ...ok, freightIn: "-5" }).errors.freightIn);
  assert.ok(readCalc({ ...ok, "low.price": "-100" }).errors.low);
  assert.ok(readCalc({ ...ok, "high.loss": "x" }).errors.high);
  assert.deepEqual(Object.keys(cleanRaw({ ...ok, invasor: "x" })).includes("invasor"), false);
});
