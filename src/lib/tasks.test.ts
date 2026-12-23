import assert from "node:assert/strict";
import { test } from "node:test";
import { dayAfter, dayToDue, dueLabel, sortTasks, taskGroup } from "./tasks";

const now = new Date("2026-12-24T01:00:00Z"); // 23/12, 22h em Brasília
test("grupos usam o dia de Brasília", () => {
  const g = (day: string | null, status: "todo" | "done" = "todo") => taskGroup({ status, due_at: day && dayToDue(day) }, now);
  assert.equal(g("2026-12-22"), "overdue");
  assert.equal(g("2026-12-23"), "today");
  assert.equal(g("2026-12-24"), "next");
  assert.equal(g(null), "someday");
  assert.equal(g("2026-12-22", "done"), "closed");
});
test("prazos: datas impossíveis são recusadas e o rótulo é relativo", () => {
  assert.equal(dayToDue("2026-02-31"), null);
  assert.equal(dayToDue("amanhã"), null);
  assert.equal(dayAfter(1, now), "2026-12-24");
  assert.deepEqual(["2026-12-22", "2026-12-23", "2026-12-24", "2026-12-28", "2027-01-05"].map((d) => dueLabel(dayToDue(d)!, now)), ["Ontem", "Hoje", "Amanhã", "28/12", "05/01/2027"]);
});
test("ordem: prazo, depois prioridade, sem prazo no fim", () => {
  const t = (id: string, due_at: string | null, priority: "low" | "urgent") => ({ id, due_at, priority });
  const d = dayToDue("2026-12-23");
  assert.deepEqual(sortTasks([t("a", null, "low"), t("b", null, "urgent"), t("c", d, "low"), t("d", d, "urgent")]).map((x) => x.id), ["d", "c", "b", "a"]);
});
