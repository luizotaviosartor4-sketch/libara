import assert from "node:assert/strict";
import { test } from "node:test";
import { bucketLabel, change, niceMax, share, smoothPath, winRate } from "./dashboard";

test("eixo: número redondo, par e nunca menor que o maior valor", () => {
  assert.deepEqual([0, 1, 2, 3, 5, 7, 9, 10, 11, 37, 99, 101, 850].map(niceMax), [2, 2, 2, 4, 6, 8, 10, 10, 12, 40, 100, 120, 1000]);
  for (let i = 0; i < 3000; i++) assert.ok(niceMax(i) >= i && niceMax(i) % 2 === 0, String(i));
});
test("rótulos, comparação e aproveitamento", () => {
  assert.equal(bucketLabel("2026-12-01", "month"), "dez");
  assert.equal(bucketLabel("2026-12-01", "month", true), "dez de 2026");
  assert.equal(bucketLabel("2026-12-21", "week", true), "Semana de 21/12");
  assert.deepEqual(change({ now: 6, before: 4 }), { text: "+50%", tone: "up" });
  assert.deepEqual(change({ now: 1, before: 4 }), { text: "-75%", tone: "down" });
  assert.deepEqual(change({ now: 5, before: 0 }), { text: "+5", tone: "up" });
  assert.deepEqual(change({ now: 0, before: 0 }), { text: "0%", tone: "same" });
  assert.equal(winRate(1, 2), 33);
  assert.equal(winRate(0, 0), null);
});
test("participação: iguais mostram o mesmo e o arredondamento não esconde nem completa", () => {
  assert.deepEqual([share(1, 3), share(0, 5), share(0, 0), share(1, 500), share(499, 500), share(5, 5)], ["33%", "0%", "0%", "<1%", ">99%", "100%"]);
});
test("curva passa por todos os pontos e não sai do intervalo entre vizinhos", () => {
  const values = [0, 0, 7, 1, 1, 9, 10, 3, 0, 0, 4];
  const n = smoothPath(values, 10).match(/-?[\d.]+/g)!.map(Number);
  const pts = Array.from({ length: n.length / 2 }, (_, i) => [n[i * 2]!, n[i * 2 + 1]!] as const);
  assert.equal(pts.length, 1 + (values.length - 1) * 3);
  values.forEach((v, i) => assert.equal(pts[i * 3]![1], 100 - v * 10));
  for (let i = 0; i < values.length - 1; i++) {
    const [a, c1, c2, b] = [0, 1, 2, 3].map((k) => pts[i * 3 + k]![1]) as [number, number, number, number];
    for (const c of [c1, c2]) assert.ok(c >= Math.min(a, b) - 0.02 && c <= Math.max(a, b) + 0.02, `${i}: ${c}`);
  }
});
