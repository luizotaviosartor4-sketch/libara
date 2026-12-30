import assert from "node:assert/strict";
import { test } from "node:test";
import { lotQty, storeFacts } from "./lots.ts";
import { lotStoreSchema } from "./validation/lots.ts";

const id = "00000000-0000-4000-8000-000000000001";
const form = { id, name: " Tênis casual ", description: "", base_price: "49,90", suggested_retail_price: "", min_order_qty: "" };

test("o lojista lê a condição e o que mais foi informado, na mesma ordem", () => {
  assert.deepEqual(storeFacts({ condition: "damaged_box", expires_on: "2027-03-01", warranty: "3 meses", certification: null, restrictions: null }),
    [["Condição", "Embalagem danificada"], ["Validade", "01/03/2027"], ["Garantia", "3 meses"]]);
  assert.deepEqual(storeFacts({ condition: null, expires_on: null, warranty: "", certification: null, restrictions: null }), []);
});

test("colocar na loja exige nome e preço; o resto pode ficar em branco", () => {
  const ok = lotStoreSchema.parse(form);
  assert.deepEqual([ok.name, ok.base_price, ok.suggested_retail_price, ok.min_order_qty, ok.description], ["Tênis casual", 49.9, null, null, null]);
  for (const bad of [{ base_price: "" }, { base_price: "0" }, { base_price: "abc" }, { name: " " }, { min_order_qty: "0" }, { suggested_retail_price: "0" }]) {
    assert.equal(lotStoreSchema.safeParse({ ...form, ...bad }).success, false, JSON.stringify(bad));
  }
});

test("lote sem quantidade é diferente de lote esgotado", () => {
  assert.equal(lotQty(null, "un"), "Quantidade não informada");
  assert.equal(lotQty(0, "un"), "Quantidade esgotada");
});
