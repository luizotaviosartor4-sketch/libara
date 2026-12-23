import { test } from "node:test";
import assert from "node:assert/strict";
import { contactsFromHistory, contactSituation, endOfToday, localDateTimeToISO, parseMoney, searchTerm, whatsappUrl } from "./leads.ts";

test("parseMoney entende os formatos brasileiros e recusa o resto", () => {
  assert.equal(parseMoney("R$ 5.000,50"), 5000.5);
  assert.equal(parseMoney("5.000"), 5000);
  assert.equal(parseMoney("5000"), 5000);
  assert.equal(parseMoney("5000.50"), 5000.5);
  assert.equal(parseMoney(""), null);
  for (const bad of ["abc", "-10", "1,2,3", "5.00.0"]) assert.ok(Number.isNaN(parseMoney(bad)), bad);
});

test("datas usam o horário de Brasília", () => {
  assert.equal(localDateTimeToISO("2026-12-23T22:30"), "2026-12-24T01:30:00.000Z");
  assert.equal(localDateTimeToISO("23/12/2026"), null);
  assert.equal(localDateTimeToISO("2026-13-40T10:00"), null);
  // 01:00 UTC ainda é o dia anterior em Brasília
  assert.equal(endOfToday(new Date("2026-12-24T01:00:00Z")).toISOString(), "2026-12-24T02:59:59.999Z");
});

test("situação do próximo contato", () => {
  const now = new Date("2026-12-23T15:00:00Z");
  assert.equal(contactSituation(null, now), "none");
  assert.equal(contactSituation("2026-12-23T14:59:00Z", now), "overdue");
  assert.equal(contactSituation("2026-12-24T02:00:00Z", now), "today");
  assert.equal(contactSituation("2026-12-24T12:00:00Z", now), "scheduled");
});

test("busca e link do WhatsApp", () => {
  assert.equal(searchTerm(" São  Paulo "), "sao%paulo");
  assert.equal(searchTerm("(11) 99999-0003"), "11999990003");
  assert.equal(searchTerm("100%_\\"), "100");
  assert.equal(whatsappUrl("11999990003"), "https://wa.me/5511999990003");
  assert.equal(whatsappUrl("999"), null);
});

test("próximo contato do cliente segue o histórico", () => {
  const a = (type: string, day: number, next: number | null = null) => ({
    type, occurred_at: `2026-01-${String(day).padStart(2, "0")}T12:00:00Z`, next_action_at: next ? `2026-01-${String(next).padStart(2, "0")}T12:00:00Z` : null,
  });
  assert.deepEqual(contactsFromHistory([]), { last: null, next: null });
  assert.deepEqual(contactsFromHistory([a("call", 1, 10)]), { last: a("", 1).occurred_at, next: a("", 10).occurred_at });
  // anotação não cumpre o agendamento; contato no dia, sim; contato bem antes, não
  assert.equal(contactsFromHistory([a("call", 1, 10), a("note", 11)]).next, a("", 10).occurred_at);
  assert.equal(contactsFromHistory([a("call", 1, 10), a("whatsapp", 10)]).next, null);
  assert.equal(contactsFromHistory([a("whatsapp", 5), a("call", 1, 10)]).next, a("", 10).occurred_at);
});
