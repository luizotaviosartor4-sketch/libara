import assert from "node:assert/strict";
import { test } from "node:test";
import { buildColumns, daysIn, nextStage, type Deal, type Stage } from "./pipeline";

const stage = (id: string, o: Partial<Stage> = {}): Stage => ({ id, code: id, name: id, is_won: false, is_lost: false, ...o });
const stages = [stage("a"), stage("b"), stage("won", { is_won: true }), stage("lost", { is_lost: true })];
const deal = (id: string, stage_id: string, estimated_value: number | null = 100): Deal => ({
  id, stage_id, estimated_value, lead_id: id, customer_id: null, title: id, company_name: id, city: null, state: null, rating: null,
  owner_name: null, next_contact_at: null, stage_changed_at: "2026-01-01T00:00:00Z", lost_reason: null,
});

test("colunas: totais incluem cartões fora da tela e acompanham a mudança", () => {
  const totals = { a: { count: 50, value: 9000 } };
  const [a, b] = buildColumns(stages, [deal("1", "a"), deal("2", "a", null)], totals, [{ id: "1", to: "b" }]);
  assert.deepEqual([a!.count, a!.value, a!.deals.map((d) => d.id)], [49, 8900, ["2"]]);
  assert.deepEqual([b!.count, b!.value, b!.deals.map((d) => d.id)], [1, 100, ["1"]]);
});
test("colunas: mudança já confirmada não conta duas vezes", () => {
  const [, b] = buildColumns(stages, [deal("1", "b")], { b: { count: 1, value: 100 } }, [{ id: "1", to: "b" }]);
  assert.deepEqual([b!.count, b!.value], [1, 100]);
});
test("colunas: vale a última de várias mudanças do mesmo cartão", () => {
  const [a, b, won] = buildColumns(stages, [deal("1", "a")], { a: { count: 1, value: 100 } }, [{ id: "1", to: "b" }, { id: "1", to: "won" }]);
  assert.deepEqual([a!.count, b!.count, won!.count], [0, 0, 1]);
});
test("próxima etapa: avança até a venda e nunca sugere perda", () => {
  assert.equal(nextStage(stages, "a")?.id, "b");
  assert.equal(nextStage(stages, "b")?.id, "won");
  assert.equal(nextStage(stages, "won"), null);
  assert.equal(nextStage(stages, "lost"), null);
});
test("tempo na etapa", () => {
  const now = Date.parse("2026-01-03T00:00:00Z");
  assert.equal(daysIn("2026-01-02T12:00:00Z", now), "menos de 1 dia nesta etapa");
  assert.equal(daysIn("2026-01-01T12:00:00Z", now), "1 dia nesta etapa");
  assert.equal(daysIn("2025-12-31T00:00:00Z", now), "3 dias nesta etapa");
});
