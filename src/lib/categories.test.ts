import { test } from "node:test";
import assert from "node:assert/strict";
import { flattenCategories, parentOptions } from "./categories.ts";

const c = (id: string, name: string, parent_id: string | null = null) => ({ id, name, parent_id, segment_id: null, active: true });
const rows = flattenCategories([c("4", "Tubos", "2"), c("1", "Moda"), c("2", "Hidráulica"), c("5", "PVC", "4"), c("6", "Órfã", "x")]);

test("árvore em ordem alfabética, com profundidade", () => {
  assert.deepEqual(rows.map((r) => [r.name, r.depth]), [["Hidráulica", 0], ["Tubos", 1], ["PVC", 2], ["Moda", 0], ["Órfã", 0]]);
});

test("uma categoria não pode ter a si mesma nem descendentes como pai", () => {
  assert.deepEqual(parentOptions(rows, "2").map((r) => r.name), ["Moda", "Órfã"]);
  assert.deepEqual(parentOptions(rows, "1").map((r) => r.id), ["2", "4", "5", "6"]);
});
