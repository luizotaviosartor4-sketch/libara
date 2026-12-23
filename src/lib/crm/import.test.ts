import assert from "node:assert/strict";
import { test } from "node:test";
import { buildRows, cellText, cleanValue, decodeText, findHeader, guessColumns, IMPORT_FIELDS, parseCsv, TEMPLATE } from "./import";

test("CSV: separadores, aspas, quebra de linha no campo e BOM", () => {
  assert.deepEqual(parseCsv('\uFEFFLoja;Obs\r\n"Bella; Flor";"linha 1\nlinha ""2"""\r\nX;\r\n'), [["Loja", "Obs"], ["Bella; Flor", 'linha 1\nlinha "2"'], ["X", ""]]);
  assert.deepEqual(parseCsv("a,b\n1,2"), [["a", "b"], ["1", "2"]]);
  assert.deepEqual(parseCsv("a\tb\n1\t2"), [["a", "b"], ["1", "2"]]);
  assert.deepEqual(parseCsv('"Potencial (R$ 1,5)";Loja\n1;2')[0], ["Potencial (R$ 1,5)", "Loja"]);
  assert.deepEqual(parseCsv(""), []);
});
test("texto do Excel antigo mantém os acentos", () => {
  assert.equal(decodeText(new Uint8Array([0x53, 0xe3, 0x6f])), "São");
  assert.equal(decodeText(new TextEncoder().encode("São")), "São");
});
test("colunas reconhecidas pelo título, sem disputar a mesma coluna", () => {
  assert.deepEqual(guessColumns(["Nome", "Celular", "Telefone", "UF", "Município", "Coluna estranha"]), { company_name: 0, whatsapp: 1, phone: 2, state: 3, city: 4 });
  // "Responsável" é a pessoa de contato; "Empresa" vence "Nome" para o nome da loja
  assert.deepEqual(guessColumns(["Nome", "Empresa", "Responsável"]), { company_name: 1, contact_name: 2 });
  const model = parseCsv(TEMPLATE)[0]!;
  assert.equal(Object.keys(guessColumns(model)).length, IMPORT_FIELDS.length);
});
test("título pode não estar na primeira linha; linhas vazias são ignoradas e a numeração é a da planilha", () => {
  const rows = [["Lista 2026"], [""], ["Loja", "Whats"], ["A", "(11) 98765-1001"], ["", ""], ["B", ""]];
  assert.equal(findHeader(rows), 2);
  assert.deepEqual(buildRows(rows, 2, { company_name: 0, whatsapp: 1 }), [{ line: 4, values: { company_name: "A", whatsapp: "11987651001" } }, { line: 6, values: { company_name: "B" } }]);
});
test("ajustes seguros de telefone, estado, classe e número", () => {
  assert.equal(cleanValue("phone", "+55 (11) 98765-1001"), "11987651001");
  assert.equal(cleanValue("phone", "5532101234"), "5532101234"); // DDD 55 sem código do país
  assert.equal(cleanValue("phone", "011 3210-1234"), "1132101234");
  assert.equal(cleanValue("state", "São Paulo"), "SP");
  assert.equal(cleanValue("state", "rj"), "RJ");
  assert.equal(cleanValue("rating", "classe a"), "A");
  assert.equal(cellText(11987651001), "11987651001");
  assert.equal(cellText(5000.5), "5000.5");
  assert.equal(cellText(null), "");
});
