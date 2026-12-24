import assert from "node:assert/strict";
import { test } from "node:test";
import { buildColumns, daysIn, needsPass, nextStage, splitBoard, wasPassed, type Deal, type Stage } from "./pipeline";

const stage = (id: string, o: Partial<Stage> = {}): Stage => ({ id, code: id, name: id, is_won: false, is_lost: false, closing: false, ...o });
const stages = [stage("a"), stage("b"), stage("won", { is_won: true }), stage("lost", { is_lost: true })];
const deal = (id: string, stage_id: string, estimated_value: number | null = 100): Deal => ({
  id, stage_id, estimated_value, lead_id: id, customer_id: null, title: id, company_name: id, city: null, state: null, rating: null,
  owner_name: null, next_contact_at: null, stage_changed_at: "2026-01-01T00:00:00Z", lost_reason: null,
  closing: false, owner_id: null, owner_sells: null, sdr_name: null, handoff_note: null,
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
test("duas partes do funil: Perdido separado e a próxima etapa atravessa para o fechamento", () => {
  const all = [stage("a"), stage("neg", { closing: true }), stage("won", { is_won: true, closing: true }), stage("lost", { is_lost: true })];
  const row = (id: string, stage_id: string, closing: boolean, stage_count: number) => ({ ...deal(id, stage_id), closing, stage_count, stage_value: 100 * stage_count });
  const b = splitBoard(all, [row("1", "a", false, 1), row("2", "lost", false, 1), row("3", "lost", true, 4)]);
  assert.deepEqual(b.stages.map((s) => [s.id, s.real, s.phase]), [["a", "a", "prospecting"], ["lost:prospecting", "lost", "prospecting"], ["neg", "neg", "closing"], ["won", "won", "closing"], ["lost:closing", "lost", "closing"]]);
  assert.deepEqual(b.deals.map((d) => d.stage_id), ["a", "lost:prospecting", "lost:closing"]);
  assert.equal(b.totals["lost:closing"]!.count, 4);
  assert.equal(nextStage(b.stages, "a")?.id, "neg");
});
test("passagem: exigida quando quem mexe ou quem cuida não fecha vendas", () => {
  assert.equal(needsPass({ closing: false, owner_id: "x", owner_sells: true }, false), true);
  assert.equal(needsPass({ closing: false, owner_id: "x", owner_sells: false }, true), true);
  assert.equal(needsPass({ closing: false, owner_id: "x", owner_sells: true }, true), false);
  assert.equal(needsPass({ closing: false, owner_id: null, owner_sells: false }, true), false);
  assert.equal(needsPass({ closing: true, owner_id: "x", owner_sells: false }, false), false);
  assert.equal(wasPassed({ closing: true, sdr_name: "" }), true);
  assert.equal(wasPassed({ closing: true, sdr_name: null }), false);
});
