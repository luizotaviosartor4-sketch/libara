import assert from "node:assert/strict";
import { test } from "node:test";
import { bucketLabel, delta, niceMax, winRate } from "./dashboard";

test("eixo: número redondo, par e nunca menor que o maior valor", () => {
  assert.deepEqual([0, 1, 2, 3, 5, 7, 9, 10, 11, 37, 99, 101, 850].map(niceMax), [2, 2, 2, 4, 6, 8, 10, 10, 12, 40, 100, 120, 1000]);
  for (let i = 0; i < 3000; i++) assert.ok(niceMax(i) >= i && niceMax(i) % 2 === 0, String(i));
});
test("rótulos, comparação e aproveitamento", () => {
  assert.equal(bucketLabel("2026-12-01", "month"), "dez");
  assert.equal(bucketLabel("2026-12-01", "month", true), "dez de 2026");
  assert.equal(bucketLabel("2026-12-21", "week", true), "Semana de 21/12");
  assert.equal(delta({ now: 5, before: 3 }), "2 a mais que no período anterior");
  assert.equal(delta({ now: 0, before: 0 }), "Igual ao período anterior");
  assert.equal(winRate(1, 2), 33);
  assert.equal(winRate(0, 0), null);
});
