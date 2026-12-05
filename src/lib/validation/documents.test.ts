import { test } from "node:test";
import assert from "node:assert/strict";
import { isValidCPF, isValidCNPJ, formatCNPJ, formatCPF, normalizeDocument } from "./documents.ts";

test("CPF", () => {
  assert.equal(isValidCPF("529.982.247-25"), true);
  assert.equal(isValidCPF("52998224724"), false);
  assert.equal(isValidCPF("111.111.111-11"), false);
  assert.equal(isValidCPF("123"), false);
});

test("CNPJ numérico", () => {
  assert.equal(isValidCNPJ("11.222.333/0001-81"), true);
  assert.equal(isValidCNPJ("11.222.333/0001-80"), false);
  assert.equal(isValidCNPJ("00000000000000"), false);
});

test("CNPJ alfanumérico (exemplo oficial da Receita Federal)", () => {
  assert.equal(isValidCNPJ("12.ABC.345/01DE-35"), true);
  assert.equal(isValidCNPJ("12abc34501de35"), true);
  assert.equal(isValidCNPJ("12.ABC.345/01DE-36"), false);
});

test("formatação", () => {
  assert.equal(formatCPF("52998224725"), "529.982.247-25");
  assert.equal(formatCNPJ("11222333000181"), "11.222.333/0001-81");
  assert.equal(formatCNPJ("12abc34501de35"), "12.ABC.345/01DE-35");
  assert.equal(normalizeDocument("12.ABC.345/01DE-35"), "12ABC34501DE35");
});
