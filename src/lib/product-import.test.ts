import assert from "node:assert/strict";
import { test } from "node:test";
import { buildRows, findHeader, parseCsv } from "./crm/import";
import { pdfRows, type PdfText } from "./crm/pdf";
import { cleanProduct, guessProductColumns, parseMarkup, priceFrom, PRODUCT_FIELDS, PRODUCT_TEMPLATE, unclearPrice } from "./product-import";

const open = (text: string) => { const rows = parseCsv(text), header = findHeader(rows, PRODUCT_FIELDS), cols = guessProductColumns(rows, header); return { rows, header, cols, built: buildRows(rows, header, cols, cleanProduct) }; };
test("lista de produtos: o modelo é reconhecido inteiro, sem dúvida sobre o preço", () => {
  const { cols, rows, header } = open(PRODUCT_TEMPLATE);
  assert.deepEqual(PRODUCT_FIELDS.map((f) => cols[f.id]), PRODUCT_FIELDS.map((_, i) => i));
  assert.equal(unclearPrice(rows[header]!, cols), false);
});
test("lista de fornecedor: 'Item' numerado não é o nome e 'Preço' sozinho gera pergunta", () => {
  const { rows, header, cols, built } = open("Tabela de preços;;;;\nItem;Cód.;Descrição;Und.;Vlr. Unit.;Qtd.\n1;AB 10;Copo 300ml;CX;R$ 1.250,50;120 un\n2;AB 11;Prato fundo;PÇ;8,9;-3\n");
  assert.equal(header, 1);
  assert.deepEqual(built.map((r) => r.values), [
    { name: "Copo 300ml", sku: "AB-10", unit: "cx", base_price: "R$ 1.250,50", stock: "120" }, { name: "Prato fundo", sku: "AB-11", unit: "un", base_price: "8,9", stock: "-3" }]);
  assert.equal(unclearPrice(rows[header]!, cols), true);
});
test("nome e descrição na mesma lista não se confundem; custo com preço não gera pergunta", () => {
  const { rows, header, cols } = open("Produto;Descrição;Custo;Preço\nCopo;De vidro;1;2\n");
  assert.deepEqual([cols.name, cols.description, cols.cost, cols.base_price], [0, 1, 2, 3]);
  assert.equal(unclearPrice(rows[header]!, cols), false);
});
test("preço a partir do custo", () => {
  assert.deepEqual([priceFrom(10, 50), priceFrom(7.99, 35), priceFrom(1.005, 0), priceFrom(0.1, 200)], [15, 10.79, 1.01, 0.3]);
  assert.deepEqual([parseMarkup(""), parseMarkup("50%"), parseMarkup("12,5"), parseMarkup("0")], [null, 50, 12.5, 0]);
  assert.ok(["-5", "abc", "1001"].every((v) => Number.isNaN(parseMarkup(v))));
});
const t = (text: string, x: number, y: number): PdfText => ({ text, x, y, w: text.length * 5, h: 10 });
test("PDF com tabela de produtos; sem tabela, não inventa", () => {
  const page = [t("Código", 40, 700), t("Descrição", 120, 700), t("Preço", 400, 700), t("A1", 40, 680), t("Copo de vidro", 120, 680), t("12,50", 400, 680), t("A2", 40, 660), t("Prato raso", 120, 660), t("9,90", 400, 660)];
  assert.deepEqual(pdfRows([page], PRODUCT_FIELDS, "name")?.rows, [["Código", "Descrição", "Preço"], ["A1", "Copo de vidro", "12,50"], ["A2", "Prato raso", "9,90"]]);
  assert.equal(pdfRows([[t("Empresa Boa", 40, 700), t("CNPJ 11.222.333/0001-81", 40, 680)]], PRODUCT_FIELDS, "name"), null);
});
