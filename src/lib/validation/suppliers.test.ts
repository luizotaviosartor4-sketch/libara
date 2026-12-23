import assert from "node:assert/strict";
import { test } from "node:test";
import { isoToLocalDateTime, localDateTimeToISO } from "../crm/leads";
import { evaluationSchema, negotiationSchema, siteUrl, supplierSchema } from "./suppliers";

const blank = Object.fromEntries(Object.keys(supplierSchema.shape).map((k) => [k, ""]));

test("fornecedor: só a empresa é obrigatória e campos vazios viram nulos", () => {
  const r = supplierSchema.parse({ ...blank, legal_name: " Fábrica " });
  assert.equal(r.legal_name, "Fábrica");
  assert.ok(Object.entries(r).every(([k, v]) => k === "legal_name" || v === null), JSON.stringify(r));
});
test("fornecedor: todo erro tem mensagem em português", () => {
  const r = supplierSchema.safeParse({ ...blank, document: "123", phone: "1", whatsapp: "1", email: "x", website: "javascript:alert(1)", state: "XX", lead_time_days: "-1" });
  assert.ok(!r.success);
  assert.equal(r.error.issues.length, 8);
  assert.ok(!r.error.issues.some((i) => /invalid|expected|too /i.test(i.message)), JSON.stringify(r.error.issues));
});
test("site: só endereços http(s)", () => {
  assert.equal(siteUrl("loja.com.br"), "https://loja.com.br/");
  assert.equal(siteUrl("@loja.oficial"), "https://instagram.com/loja.oficial");
  assert.equal(siteUrl("http://a.com/x?y=1"), "http://a.com/x?y=1");
  for (const bad of ["javascript:alert(1)", "data:text/html,x", "loja", "@a/../b", "https://a@evil.com", "http://"]) assert.equal(siteUrl(bad), null, bad);
});
test("negociação e avaliação", () => {
  const n = negotiationSchema.parse({ subject: "Prazo", status: "open", terms: "", estimated_value: "1.500,00", next_action_at: "" });
  assert.equal(n.estimated_value, 1500);
  assert.ok(!negotiationSchema.safeParse({ ...n, status: "x" }).success);
  assert.ok(evaluationSchema.safeParse({ quality: "5", delivery: "1", price: "3", service: "4", comment: "" }).success);
  const e = evaluationSchema.safeParse({ quality: "0", delivery: "6", price: "x", comment: "" });
  assert.deepEqual(e.error!.issues.map((i) => i.message), Array(4).fill("Dê uma nota"));
});
test("data do campo vai e volta sem mudar o horário", () => {
  for (const v of ["2026-12-31T23:30", "2027-01-01T00:00", "2027-02-28T14:05"]) assert.equal(isoToLocalDateTime(localDateTimeToISO(v)!), v);
});
