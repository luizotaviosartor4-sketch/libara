import { test } from "node:test";
import assert from "node:assert/strict";
import {
  buildSpecs, decimalInput, discountRuleSchema, parseDecimal, productSchema, quantityBreakSchema, slugify,
} from "./catalog.ts";

test("parseDecimal aceita formato brasileiro e internacional", () => {
  assert.equal(parseDecimal("1.234,56"), 1234.56);
  assert.equal(parseDecimal("1234,5"), 1234.5);
  assert.equal(parseDecimal("1234.56"), 1234.56);
  assert.equal(parseDecimal("R$ 12"), 12);
  assert.equal(parseDecimal("12,5%"), 12.5);
  assert.equal(parseDecimal(""), null);
  assert.equal(parseDecimal(null), null);
  assert.ok(Number.isNaN(parseDecimal("doze")));
  assert.ok(Number.isNaN(parseDecimal("1,2,3")));
});

test("decimalInput formata para o campo", () => {
  assert.equal(decimalInput(1234.5), "1234,5");
  assert.equal(decimalInput("20.00"), "20");
  assert.equal(decimalInput(null), "");
});

test("slugify igual ao do banco", () => {
  assert.equal(slugify("Fone Bluetooth Pró — 2ª geração"), "fone-bluetooth-pro-2a-geracao");
  assert.equal(slugify("  --Áudio!! "), "audio");
});

test("buildSpecs ignora linhas vazias e limita tamanho", () => {
  assert.deepEqual(buildSpecs(["Potência", "", "Cor", "Peso"], ["20W", "x", "  Preto ", ""]), { Potência: "20W", Cor: "Preto" });
});

const baseProduct = {
  sku: "LB-CB-001", name: "Cabo USB-C 1m", slug: "", short_description: "", description: "",
  category_id: "", brand_id: "", base_price: "19,90", suggested_retail_price: "", min_stock: "5",
  unit: "un", min_order_qty: "1", order_multiple: "1", weight_grams: "", length_cm: "", width_cm: "",
  height_cm: "", ean: "", ncm: "8544.42.00", launched_at: "", active: "on",
};

test("produto válido com campos opcionais vazios", () => {
  const r = productSchema.safeParse(baseProduct);
  assert.ok(r.success, JSON.stringify(r.error?.issues));
  assert.equal(r.data.base_price, 19.9);
  assert.equal(r.data.ncm, "85444200");
  assert.equal(r.data.category_id, null);
  assert.equal(r.data.active, true);
  assert.equal(r.data.is_featured, false);
});

test("produto: preço sugerido menor que o de tabela é recusado", () => {
  const r = productSchema.safeParse({ ...baseProduct, suggested_retail_price: "10" });
  assert.ok(!r.success);
  assert.equal(r.error.issues[0]?.path[0], "suggested_retail_price");
});

test("produto: preço inválido e SKU com espaço são recusados", () => {
  const r = productSchema.safeParse({ ...baseProduct, base_price: "abc", sku: "LB 01" });
  assert.ok(!r.success);
  const paths = r.error.issues.map((i) => i.path[0]);
  assert.ok(paths.includes("base_price") && paths.includes("sku"));
});

test("regra de desconto exige o alvo escolhido", () => {
  const r = discountRuleSchema.safeParse({
    name: "Black Friday", scope: "category", category_id: "", target: "tier", tier_id: "",
    discount_percent: "15", min_quantity: "1", active: "on",
  });
  assert.ok(!r.success);
  const paths = r.error.issues.map((i) => i.path[0]);
  assert.deepEqual(paths.sort(), ["category_id", "tier_id"]);
});

test("regra de desconto: percentual fora da faixa e datas invertidas", () => {
  const r = discountRuleSchema.safeParse({
    name: "Teste", scope: "all", target: "all", discount_percent: "100", min_quantity: "1",
    starts_at: "2026-12-20T10:00", ends_at: "2026-12-19T10:00",
  });
  assert.ok(!r.success);
  const paths = r.error.issues.map((i) => i.path[0]);
  assert.ok(paths.includes("discount_percent") && paths.includes("ends_at"));
});

test("faixa de quantidade começa em 2 unidades", () => {
  assert.ok(!quantityBreakSchema.safeParse({ applies_to: "all", min_quantity: "1", discount_percent: "5" }).success);
  assert.ok(quantityBreakSchema.safeParse({ applies_to: "all", min_quantity: "10", discount_percent: "5" }).success);
});
