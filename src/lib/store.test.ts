import assert from "node:assert/strict";
import { test } from "node:test";
import { categoryNodes, filterParams, firstQty, offerPrice, quickQty, readFilters, recentIds, resale, stepAbove, stepQty } from "./store.ts";

const unit = { fraction: false, min: 1, multiple: 1 };
test("primeira quantidade respeita a mínima e o múltiplo", () => {
  assert.equal(firstQty(unit), 1);
  assert.equal(firstQty({ fraction: false, min: 10, multiple: 6 }), 12);
  assert.equal(firstQty({ fraction: true, min: 0.5, multiple: 1 }), 0.5);
});
test("mais e menos andam de múltiplo em múltiplo e saem do carrinho abaixo da mínima", () => {
  assert.equal(stepQty(unit, 0, true), 1);
  assert.equal(stepQty(unit, 1, false), 0);
  assert.equal(stepQty({ fraction: false, min: 6, multiple: 6 }, 6, true), 12);
  assert.equal(stepQty({ fraction: false, min: 6, multiple: 6 }, 6, false), 0);
  assert.equal(stepQty({ fraction: true, min: 0.5, multiple: 1 }, 1.2, true), 2.2);
  assert.equal(stepQty({ fraction: true, min: 0.5, multiple: 1 }, 1.2, false), 0);
});
const cat = (id: string, parent_id: string | null, products: number) => ({ id, name: id, slug: id, parent_id, products });
test("categorias somam as de dentro e escondem as vazias", () => {
  const tree = categoryNodes([cat("a", null, 1), cat("b", "a", 2), cat("vazia", null, 0), cat("solta", "inativa", 3)]);
  assert.deepEqual(tree.map((c) => [c.id, c.total]), [["a", 3], ["solta", 3]]);
  assert.deepEqual(tree[0]?.ids, ["a", "b"]);
});
test("categorias em círculo não travam a loja", () => {
  assert.doesNotThrow(() => categoryNodes([cat("x", "y", 1), cat("y", "x", 1), cat("z", "z", 1)]));
});
test("filtros da loja: vão e voltam do endereço, e valor estranho é ignorado", () => {
  const read = (q: string) => readFilters((k) => new URLSearchParams(q).get(k) ?? "");
  const all = { ordem: "-preco", estoque: "1", oferta: "1", favoritos: "1", marca: "acme" };
  assert.deepEqual(filterParams(read(new URLSearchParams(all).toString())), all);
  assert.deepEqual(filterParams(read("ordem=toString&estoque=sim&oferta=0")), {});
});
test("quantidades prontas respeitam a mínima e o múltiplo", () => {
  assert.deepEqual(quickQty(unit), [1, 5, 10, 20]);
  assert.deepEqual(quickQty({ fraction: false, min: 10, multiple: 6 }), [12, 24, 60, 120]);
  assert.deepEqual(quickQty({ fraction: true, min: 0.5, multiple: 1 }), [1, 5, 10, 20]);
  assert.deepEqual(quickQty({ fraction: true, min: 2.5, multiple: 1 }), [2.5, 5, 12.5, 25]);
});
test("conta da revenda", () => {
  assert.deepEqual(resale(10, 25, 6), { unit: 15, total: 90, percent: 60 });
  assert.equal(resale(17.01, 15, 1).unit, -2.01);
  assert.equal(resale(10, 0, 1).percent, 0);
});
test("comprar de novo: mais recentes primeiro, sem repetir nem produto apagado", () => {
  const o = (...ids: (string | null)[]) => ({ order_items: ids.map((product_id) => ({ product_id })) });
  assert.deepEqual(recentIds([o("a", null), o("b", "a"), o("c")]), ["a", "b", "c"]);
  assert.deepEqual(recentIds([o("a", "b", "c")], 2), ["a", "b"]);
});
test("oferta e quantidade em cascata, até o limite", () => {
  assert.equal(offerPrice(100, 20, 10, 60), 72);
  assert.equal(offerPrice(100, 50, 50, 60), 40);
  assert.equal(offerPrice(18.9, 0, 0, 60), 18.9);
});
test("faixa de quantidade cai em um múltiplo que dá para comprar", () => {
  assert.equal(stepAbove({ fraction: false, min: 6, multiple: 6 }, 20), 24);
  assert.equal(stepAbove({ fraction: false, min: 10, multiple: 1 }, 5), 10);
  assert.equal(stepAbove({ fraction: true, min: 1, multiple: 1 }, 12.5), 12.5);
});
