import assert from "node:assert/strict";
import { test } from "node:test";
import { averageCost, daysSince, movementLabel, stockLevel } from "../stock";
import { reservationSchema, stockSchema } from "./stock";

const request = "3f2504e0-4f89-41d3-9a0c-0305e82c3301";
const errors = (r: { success: boolean; error?: { issues: { message: string }[] } }) => (r.success ? "" : r.error!.issues.map((i) => i.message).join("|"));

test("custo médio igual ao do banco", () => {
  assert.equal(averageCost(100, 8, 100, 10), 9);
  assert.equal(averageCost(0, 70, 10, 50), 50);
  assert.equal(averageCost(5, null, 10, 50), 50);
  assert.equal(averageCost(3, 10, 4, 7.77), 8.7257);
});
test("lançamento exige o que cada tipo precisa, em português", () => {
  assert.match(errors(stockSchema.safeParse({ kind: "purchase", quantity: "", unit_cost: "", supplier_id: "", note: "", request })), /Informe a quantidade\|Informe quanto custou/);
  assert.match(errors(stockSchema.safeParse({ kind: "out", quantity: "2", reason: "", note: "", request })), /Escolha o motivo/);
  assert.match(errors(stockSchema.safeParse({ kind: "out", quantity: "0", reason: "loss", note: "", request })), /Quantidade inválida/);
  assert.equal(errors(stockSchema.safeParse({ kind: "count", quantity: "0", note: "", request })), "");
  assert.equal(errors(stockSchema.safeParse({ kind: "venda", quantity: "1", note: "", request })), "Escolha o tipo de lançamento");
});
test("reserva precisa dizer para quem é e não vence no passado", () => {
  const base = { quantity: "2", customer_id: "", note: "", until: "" };
  assert.match(errors(reservationSchema.safeParse(base)), /para quem/);
  assert.match(errors(reservationSchema.safeParse({ ...base, note: "Ana", until: "2020-01-01" })), /data futura/);
  assert.equal(errors(reservationSchema.safeParse({ ...base, note: "Ana", until: "2099-01-01" })), "");
});
test("nomes, dias e nível", () => {
  assert.equal(movementLabel({ type: "adjustment_out", reason: "loss", reversal_of: null }), "Perda ou avaria");
  assert.equal(movementLabel({ type: "inventory", reason: null, reversal_of: 4 }), "Lançamento desfeito");
  assert.equal(daysSince("2026-01-01T00:00:00Z", Date.parse("2026-03-02T12:00:00Z")), 60);
  assert.equal(stockLevel(5, 0), null);
  assert.equal(stockLevel(12, 12)!.toFixed(0), "33");
  assert.equal(stockLevel(-4, 12), 0);
});
