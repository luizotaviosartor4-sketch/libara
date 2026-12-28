import assert from "node:assert/strict";
import { test } from "node:test";
import { buildRows, findHeader, guessColumns, parseCsv } from "./crm/import";
import { cleanLot, dateValue, LOT_FIELDS, LOT_TEMPLATE } from "./lot-import";
import { buyerSchema, priceSchema, weightsSchema } from "./validation/match";
import { fieldErrors } from "./validation/schemas";

test("planilha de lotes: acha os títulos e ajusta sem mudar a informação", () => {
  const rows = parseCsv("Lista de sobras;;\nProduto;Qtd;Preço;Condição;UF;Validade;Frete;Unidade\nTênis;1.500;R$ 40,00;Novo;São Paulo;31/12/2027;CIF;Pares\n");
  const header = findHeader(rows, LOT_FIELDS), cols = guessColumns(rows[header]!, LOT_FIELDS);
  assert.equal(header, 1);
  assert.deepEqual(buildRows(rows, header, cols, cleanLot), [{ line: 3, values: { title: "Tênis", quantity: "1.500", asking_price: "R$ 40,00", condition: "new", state: "SP", expires_on: "2027-12-31", freight: "supplier", unit: "par" } }]);
});
test("planilha de lotes: o modelo é reconhecido inteiro", () => {
  const cols = guessColumns(LOT_TEMPLATE.split("\r\n")[0]!.split(";"), LOT_FIELDS);
  assert.deepEqual(LOT_FIELDS.map((f) => cols[f.id]), LOT_FIELDS.map((_, i) => i));
});
test("planilha de lotes: o que não reconhece fica como está", () => {
  assert.equal(cleanLot("condition", "meia-boca"), "meia-boca");
  assert.deepEqual([cleanLot("quantity", "12.5"), cleanLot("quantity", "1.500")], ["12,5", "1.500"]);
  assert.deepEqual(["31/02/2027", "1/3/27", "2027-05-01", "logo"].map(dateValue), ["31/02/2027", "2027-03-01", "2027-05-01", "logo"]);
});

const buyer = { category_ids: [], conditions: [], states: [], channels: [], budget: "", min_quantity: "", target_margin_pct: "", max_turnover_days: "", freight: "", payment_terms: "", notes: "", looking: true };
test("perfil do comprador: tudo é opcional e os erros são claros", () => {
  assert.ok(buyerSchema.safeParse(buyer).success);
  const r = buyerSchema.safeParse({ ...buyer, budget: "0", target_margin_pct: "100", max_turnover_days: "30,5", states: ["XX"] });
  assert.deepEqual(Object.keys(fieldErrors(r.error!)).map((k) => k.split(".")[0]).sort(), ["budget", "max_turnover_days", "states", "target_margin_pct"]);
  assert.equal(buyerSchema.parse({ ...buyer, target_margin_pct: "25%" }).target_margin_pct, 25);
});
const price = { lot_id: "11111111-1111-4111-8111-111111111111", audience: "consumer", equivalent: "yes", seller: "Loja", url: "https://loja.com/x", price: "30", pack_qty: "", freight: "", condition: "new", variant: "", note: "", observed_on: "2026-12-01" };
test("preço de mercado: origem, data e valor são obrigatórios", () => {
  const errs = (o: object) => { const r = priceSchema.safeParse({ ...price, ...o }); return r.success ? [] : Object.keys(fieldErrors(r.error)); };
  assert.deepEqual(errs({}), []);
  assert.deepEqual(errs({ url: "" }), ["url"]);
  assert.deepEqual(errs({ url: "", note: "Vitrine" }), []);
  assert.deepEqual(errs({ url: "javascript:alert(1)" }), ["url"]);
  assert.deepEqual(errs({ price: "", url: "", seller: "" }).sort(), ["price", "seller", "url"]);
  assert.deepEqual(errs({ observed_on: "2099-01-01" }), ["observed_on"]);
  assert.equal(priceSchema.parse(price).pack_qty, 1);
});
test("pesos da nota somam 100", () => {
  const w = { contribution: "25", price: "20", demand: "20", turnover: "15", quality: "10", logistics: "10" };
  assert.ok(weightsSchema.safeParse(w).success);
  assert.match(fieldErrors(weightsSchema.safeParse({ ...w, price: "30" }).error!).sum!, /somam 110/);
});
