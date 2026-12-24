import assert from "node:assert/strict";
import { test } from "node:test";
import { categoryNodes, firstQty, stepQty } from "./store.ts";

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
