import assert from "node:assert/strict";
import { test } from "node:test";
import { formatQty, grossMargin, isValidEan, parseQty, thumbPath } from "../products";
import { productSchema, productSupplierSchema, offerSchema } from "./products";

const base = { name: "Tênis", sku: "", category_id: "", base_price: "100,00", suggested_retail_price: "", unit: "par", min_order_qty: "", min_stock: "", ean: "", ncm: "", short_description: "", description: "" };

test("margem bruta sobre o preço de venda", () => {
  assert.equal(grossMargin(100, 60), 40);
  assert.equal(grossMargin(100, 120), -20);
  assert.equal(grossMargin(3, 2), 33.3);
  assert.equal(grossMargin(100, 0), 100);
  for (const [p, c] of [[0, 5], [null, 5], [10, null], [NaN, 5]] as const) assert.equal(grossMargin(p, c), null);
});
test("quantidades no formato brasileiro", () => {
  assert.equal(parseQty("1.000"), 1000);
  assert.equal(parseQty("2,5"), 2.5);
  assert.equal(parseQty(""), null);
  for (const v of ["2.5", "-1", "abc", "1,2345"]) assert.ok(Number.isNaN(parseQty(v)), v);
});
test("quantidade com a unidade no singular e no plural", () => {
  assert.equal(formatQty(1, "par"), "1 par");
  assert.equal(formatQty(30, "par"), "30 pares");
  assert.equal(formatQty(0, "cx"), "0 caixas");
  assert.equal(formatQty(2.5, "m2"), "2,5 m²");
  assert.equal(formatQty(1000, "un"), "1.000 un");
});
test("código de barras confere o dígito", () => {
  for (const v of ["7891000315507", "96385074", "036000291452"]) assert.ok(isValidEan(v), v);
  for (const v of ["7891000315508", "123", "789100031550a"]) assert.ok(!isValidEan(v), v);
});
test("miniatura fica ao lado da foto", () => assert.equal(thumbPath("a.b/c.jpg"), "a.b/c-p.jpg"));

test("produto: só nome, preço e unidade são obrigatórios", () => {
  const r = productSchema.parse(base);
  assert.equal(r.base_price, 100);
  assert.equal(r.allow_fraction, false);
  assert.ok(!("cost" in r) || r.cost === undefined);
  assert.equal(productSchema.parse({ ...base, cost: "" }).cost, null);
});
test("produto: erros em português", () => {
  const r = productSchema.safeParse({ ...base, name: "", sku: "ação 1", base_price: "", unit: "xx", ean: "123", ncm: "12", category_id: "x" });
  assert.ok(!r.success);
  const text = r.error.issues.map((i) => i.message).join("|");
  for (const m of ["Informe o nome", "Use só letras", "Informe o preço", "Escolha a unidade", "Código de barras", "NCM", "Opção inválida"]) assert.match(text, new RegExp(m));
  assert.doesNotMatch(text, /invalid|expected/i);
});
test("fração só nas unidades que aceitam", () => {
  assert.ok(!productSchema.safeParse({ ...base, min_order_qty: "1,5" }).success);
  assert.equal(productSchema.parse({ ...base, unit: "kg", min_order_qty: "1,5" }).min_order_qty, 1.5);
  assert.ok(!productSchema.safeParse({ ...base, min_order_qty: "0" }).success);
});
test("fornecedor do produto", () => {
  const r = productSupplierSchema.safeParse({ supplier_id: "", cost_price: "x", supplier_sku: "", min_quantity: "", lead_time_days: "" });
  assert.ok(!r.success);
  assert.doesNotMatch(r.error.issues.map((i) => i.message).join("|"), /invalid|expected/i);
});

test("ofertas: limite, data e faixas crescentes", () => {
  const s = offerSchema(60, "2026-12-29");
  const ok = (offer: unknown, breaks: unknown[] = []) => s.safeParse({ offer, breaks }).success;
  assert.ok(ok(null));
  assert.ok(ok({ percent: 15, until: "2026-12-29" }, [{ quantity: 50, percent: 10 }, { quantity: 10, percent: 5 }]));
  assert.ok(!ok({ percent: 61, until: null }));
  assert.ok(!ok({ percent: 0, until: null }));
  assert.ok(!ok({ percent: NaN, until: null }));
  assert.ok(!ok({ percent: 10, until: "2026-12-28" }));
  assert.ok(!ok(null, [{ quantity: 10, percent: 5 }, { quantity: 10, percent: 8 }]));
  assert.ok(!ok(null, [{ quantity: 10, percent: 8 }, { quantity: 50, percent: 8 }]));
  assert.ok(!ok(null, [{ quantity: 1, percent: 8 }]));
});
