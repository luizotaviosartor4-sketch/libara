import assert from "node:assert/strict";
import { test } from "node:test";
import { guessColumns, SUPPLIER_IMPORT_FIELDS } from "./import";
import { pdfRecords, pdfRows, rowsToRecords, type PdfText } from "./pdf";

/** Texto na posição (x, y contado de cima), com largura parecida com a real. */
const t = (x: number, top: number, text: string, h = 10): PdfText => ({ text, x, y: 800 - top, w: text.length * h * 0.5, h });
const read = (...pages: PdfText[][]) => pdfRows(pages, SUPPLIER_IMPORT_FIELDS);

test("PDF em tabela: colunas pela posição, células vazias, cabeçalho repetido e rodapé", () => {
  const head = (top: number) => [t(20, top, "Fornecedor"), t(200, top, "CNPJ"), t(320, top, "Telefone")];
  const r = read(
    [t(20, 10, "Lista 2026"), ...head(40), t(20, 60, "Alfa Ltda"), t(200, 60, "11.222.333/0001-81"), t(320, 60, "(11) 3333-4444"), t(20, 80, "Beta Ltda"), t(320, 80, "(11) 3333-5555"), t(20, 100, "Gama Ltda"), t(20, 300, "Emitido pelo sistema"), t(20, 780, "Página 1 de 2")],
    [...head(20), t(20, 40, "Delta Ltda"), t(200, 40, "22.333.444/0001-81")],
  )!;
  assert.equal(r.kind, "table");
  assert.deepEqual(r.rows, [["Fornecedor", "CNPJ", "Telefone"], ["Alfa Ltda", "11.222.333/0001-81", "(11) 3333-4444"], ["Beta Ltda", "", "(11) 3333-5555"], ["Gama Ltda", "", ""], ["Delta Ltda", "22.333.444/0001-81", ""]]);
  assert.deepEqual(rowsToRecords(r.rows, guessColumns(r.rows[0]!, SUPPLIER_IMPORT_FIELDS))[0], { company_name: "Alfa Ltda", document: "11.222.333/0001-81", phone: "(11) 3333-4444" });
});
test("PDF em tabela: célula quebrada em duas linhas continua sendo uma empresa", () => {
  const row = (top: number, n: string) => [t(20, top, `Comércio de`), t(20, top + 12, `Calçados ${n}`), t(200, top, "11.222.333/0001-"), t(200, top + 12, "81"), t(320, top + 6, "(11) 3333-4444")];
  const r = read([t(20, 10, "Empresa"), t(200, 10, "CNPJ"), t(320, 10, "Telefone"), ...row(40, "Um"), ...row(75, "Dois")])!;
  assert.deepEqual(r.rows.slice(1), [["Comércio de Calçados Um", "11.222.333/0001-81", "(11) 3333-4444"], ["Comércio de Calçados Dois", "11.222.333/0001-81", "(11) 3333-4444"]]);
});
test("Cartão CNPJ: rótulo em cima do valor, e fantasia separada da razão social", () => {
  const s = 6;
  assert.deepEqual(pdfRecords([[
    t(20, 10, "NÚMERO DE INSCRIÇÃO", s), t(20, 20, "11.222.333/0001-81"), t(300, 10, "DATA DE ABERTURA", s), t(300, 20, "03/05/2010"),
    t(20, 40, "NOME EMPRESARIAL", s), t(20, 50, "ALFA CALCADOS LTDA"), t(20, 70, "TÍTULO DO ESTABELECIMENTO (NOME DE FANTASIA)", s), t(20, 80, "ALFA CALÇADOS"), t(400, 70, "PORTE", s), t(400, 80, "ME"),
    t(20, 100, "CEP", s), t(120, 100, "BAIRRO/DISTRITO", s), t(260, 100, "MUNICÍPIO", s), t(420, 100, "UF", s), t(20, 110, "92.010-000"), t(120, 110, "CENTRO"), t(260, 110, "NOVO HAMBURGO"), t(420, 110, "RS"),
    t(20, 130, "ENDEREÇO ELETRÔNICO", s), t(300, 130, "TELEFONE", s), t(20, 140, "CONTATO@EXEMPLO.COM.BR"), t(300, 140, "(51) 3222-1000"),
  ]]), [{ document: "11.222.333/0001-81", company_name: "ALFA CALCADOS LTDA", trade_name: "ALFA CALÇADOS", city: "NOVO HAMBURGO", state: "RS", email: "contato@exemplo.com.br", phone: "(51) 3222-1000" }]);
});
test("fichas com rótulos: cada razão social começa uma empresa", () => {
  const r = pdfRecords([[t(20, 10, "Razão Social: Alfa Ltda"), t(20, 25, "Tel: (51) 3222-1001 E-mail: a@exemplo.com.br"), t(20, 60, "Razão Social: Beta Ltda"), t(20, 75, "Celular: (51) 98888-1001")]]);
  assert.deepEqual(r, [{ company_name: "Alfa Ltda", phone: "(51) 3222-1001", email: "a@exemplo.com.br" }, { company_name: "Beta Ltda", whatsapp: "(51) 98888-1001" }]);
});
test("texto corrido: nome vem antes do contato, e só é WhatsApp o que o arquivo diz", () => {
  const r = pdfRecords([[t(20, 10, "1. Alfa"), t(20, 25, "Rua X, 10, Franca - SP"), t(20, 40, "WhatsApp (16) 99123-4500"), t(20, 90, "Beta"), t(20, 105, "(16) 99123-4501")]]);
  assert.deepEqual(r, [{ whatsapp: "(16) 99123-4500", city: "Franca", state: "SP", company_name: "Alfa" }, { phone: "(16) 99123-4501", company_name: "Beta" }]);
});
test("a mesma empresa repetida em toda página entra uma vez, e documento sem empresa não inventa nada", () => {
  const page = [t(20, 10, "Alfa"), t(20, 25, "(16) 3123-4500")];
  assert.equal(pdfRecords([page, page]).length, 1);
  assert.equal(read([t(20, 10, "Ata da reunião"), t(20, 40, "Preço R$ 1.234,56, CEP 92.010-000, pedido 11987654321")]), null);
  assert.equal(read([]), null);
});
