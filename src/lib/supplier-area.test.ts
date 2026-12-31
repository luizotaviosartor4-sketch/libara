import assert from "node:assert/strict";
import { test } from "node:test";
import { HOME, kindOf } from "./auth/permissions";
import { groupLots, lotLine, soldShare, type SupplierLot } from "./supplier-area";

const lot = (p: Partial<SupplierLot>): SupplierLot => ({ id: "1", title: "Mochilas", unit: "un", stage: "selling", price: 10, at: "2026-12-01", left: 100, hold: 0, prepare: 0, sold: 0, missing: [], cover: null, ...p });

test("cada lote aparece uma vez, no momento certo", () => {
  const groups = groupLots([lot({ stage: "review" }), lot({ stage: "approved" }), lot({ stage: "fix" }), lot({ stage: "paused" }), lot({ stage: "selling" }), lot({ stage: "reserved" }), lot({ stage: "sold" }), lot({ stage: "closed" }), lot({ prepare: 3, sold: 3 })]);
  assert.deepEqual(groups.map((g) => [g.key, g.items.length]), [["prepare", 1], ["fix", 2], ["selling", 2], ["review", 2], ["done", 2]]);
  assert.deepEqual(groupLots([]), []);
});
test("quanto já saiu", () => {
  assert.equal(soldShare({ left: 70, hold: 6, sold: 24 }), 24);
  assert.equal(soldShare({ left: 0, hold: 0, sold: 40 }), 100);
  assert.equal(soldShare({ left: 0, hold: 0, sold: 0 }), 0);
});
test("resumo da quantidade", () => {
  assert.equal(lotLine(lot({})), "100 un");
  assert.equal(lotLine(lot({ left: 70, hold: 6, sold: 24, unit: "par" })), "24 pares de 100 pares já vendidos");
  assert.equal(lotLine(lot({ stage: "sold", left: 0, sold: 40 })), "40 un no total");
});
test("cada login vai para a sua área", () => {
  assert.equal(HOME[kindOf({ staff_role: "ceo" })], "/admin");
  assert.equal(HOME[kindOf({ invite_supplier_id: "x" })], "/fornecedor");
  assert.equal(HOME[kindOf({ provider: "email" })], "/conta");
  assert.equal(HOME[kindOf(undefined)], "/conta");
});
