import assert from "node:assert/strict";
import { test } from "node:test";
import { addMonths, coverText, goalStatus, monthName, readMonth, readWindow, rhythmText } from "./intel";

test("meta: no meio do mês", () => {
  const g = goalStatus({ target: 3100, sold: 1000 }, "2026-12-01", "2026-12-10");
  assert.equal(g.phase, "current"); assert.equal(g.pct, 32); assert.equal(g.expected, 32); assert.equal(g.missing, 2100);
  assert.equal(Math.round(g.perDay!), 95); assert.equal(Math.round(g.projected!), 3100);
});
test("meta: quase não é batida, batida passa de 100", () => {
  assert.equal(goalStatus({ target: 1000, sold: 999.99 }, "2026-12-01", "2026-12-31").pct, 99);
  const g = goalStatus({ target: 1000, sold: 1255 }, "2026-12-01", "2026-12-31");
  assert.ok(g.reached); assert.equal(g.pct, 125); assert.equal(g.perDay, null);
});
test("meta: começo do mês não projeta; passado e futuro", () => {
  assert.equal(goalStatus({ target: 10, sold: 5 }, "2026-12-01", "2026-12-04").projected, null);
  assert.equal(goalStatus({ target: 10, sold: 5 }, "2026-11-01", "2026-12-04").expected, 100);
  assert.equal(goalStatus({ target: 10, sold: 0 }, "2027-01-01", "2026-12-04").phase, "future");
});
test("meses e filtros do endereço", () => {
  assert.equal(addMonths("2026-12-01", 1), "2027-01-01"); assert.equal(addMonths("2026-01-01", -1), "2025-12-01");
  assert.equal(monthName("2026-03-01", true), "março de 2026");
  assert.equal(readMonth("2026-11", "2026-12-24"), "2026-11-01");
  for (const bad of ["2020-01", "2027-06", "x", undefined, "2026-13"]) assert.equal(readMonth(bad, "2026-12-24"), "2026-12-01");
  assert.equal(readWindow("30"), 30); assert.equal(readWindow("999"), 60);
});
test("textos", () => {
  assert.equal(rhythmText({ every: 1, days: 9 }), "Costuma comprar todo dia e está há 9 dias sem comprar.");
  assert.equal(rhythmText({ every: null, days: 9 }), "Última compra há 9 dias.");
  assert.equal(rhythmText({ every: 38, days: 20 }), "Última compra há 20 dias. Costuma comprar a cada 38 dias.");
  assert.equal(rhythmText({ every: 5, days: 0 }), "Comprou hoje. Costuma comprar a cada 5 dias.");
  assert.equal(coverText({ available: 0, cover_days: 0 }), "Acabou"); assert.equal(coverText({ available: 1, cover_days: 0 }), "Acaba hoje"); assert.equal(coverText({ available: 9, cover_days: 1 }), "Acaba em cerca de 1 dia");
});
