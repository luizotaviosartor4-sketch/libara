import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { cellText, financeReport, salesReport, salesSeries, stockReport, teamReport, type SalesData } from "./build";
import { checkDates, periodText, readPeriod } from "./period";
import { reportSheet } from "./sheet";

const has = (list: string | unknown[] | null | undefined, x: unknown) => assert.ok((list as unknown[] | null)?.includes(x), `${String(list)} não tem ${String(x)}`);
const TODAY = "2026-12-24";
const plain = (s: string | undefined) => s?.replace(/\u00a0/g, " ");
describe("período", () => {
  const read = (id: string, ahead = false, from = "", to = "") => { const p = readPeriod(id, from, to, TODAY, ahead); return `${p.id} ${p.from} ${p.to}${p.error ? ` ${p.error}` : ""}`; };
  it("resolve os prontos", () => {
    assert.equal(read(""), "mes 2026-12-01 2026-12-24");
    assert.equal(read("mes", true), "mes 2026-12-01 2026-12-31");
    assert.equal(read("mes-passado"), "mes-passado 2026-11-01 2026-11-30");
    assert.equal(read("7d"), "7d 2026-12-18 2026-12-24");
    assert.equal(read("ano"), "ano 2026-01-01 2026-12-24");
    assert.equal(read("ano-passado"), "ano-passado 2025-01-01 2025-12-31");
    assert.equal(read("prox-30", true), "prox-30 2026-12-24 2027-01-22");
    assert.equal(read("prox-30"), "mes 2026-12-01 2026-12-24");
    assert.equal(readPeriod("mes-passado", "", "", "2027-01-05").from, "2026-12-01");
  });
  it("confere as datas digitadas", () => {
    assert.equal(read("datas", false, "2026-02-10", "2026-03-05"), "datas 2026-02-10 2026-03-05");
    assert.equal(read("datas"), "datas 2026-12-01 2026-12-24");
    has(read("datas", false, "2026-02-30", "2026-03-05"), "Preencha as duas datas.");
    has(checkDates("2026-03-05", "2026-03-01"), "depois da inicial");
    has(checkDates("2020-01-01", "2026-01-01"), "2 anos");
    has(checkDates("0026-01-01", "2026-01-01"), "ano");
  });
  it("escreve o período", () => {
    assert.equal(periodText({ from: "2026-11-01", to: "2026-11-30" }), "novembro de 2026");
    assert.equal(periodText({ from: "2026-12-01", to: TODAY }), "01/12/2026 a 24/12/2026");
    assert.equal(periodText({ from: TODAY, to: TODAY }), "24/12/2026");
  });
});

const row = { key: "2026-12-01", name: null, detail: null, seller: null, last: "2026-12-01", sales: 1, customers: 1, quantity: null, unit: null, value: 75, shipping: 5, items: 70, profit: 30 };
const sales = (over: Partial<SalesData> = {}): SalesData => ({ unit: "day", count: 2, totals: { value: 100, before: 50, sales: 2, sales_before: 1, customers: 2, shipping: 5, items: 95, profit: null }, rows: [row, { ...row, key: "2026-12-03", value: 25, shipping: 0, items: 25, profit: null }], ...over });
const links = { customers: true, products: false };
describe("relatórios", () => {
  it("toda linha e o total têm uma célula por coluna", () => {
    const d = sales();
    const list = [...(["periodo", "venda", "cliente", "produto", "vendedor", "categoria", "segmento"] as const).map((g) => salesReport(d, g, links)),
      stockReport({ count: 1, value: 10, totals: { products: 1, low: 0, out: 0, idle: 0, value: 10, uncosted: 0 }, rows: [{ id: "p", name: "A", sku: "1", category: null, unit: "un", quantity: 1, reserved: 0, available: 1, minimum: 0, situation: "ok", cost: 10, value: 10, qty_in: 0, qty_out: 0 }] }, "all"),
      financeReport({ count: 1, overdue_all: 5, totals: { amount: 5, paid: 0, open: 0, overdue: 5, late: 1 }, shown: { amount: 5, paid: 0, open: 5 }, rows: [{ id: "r", order_id: null, number: null, customer: "A", installment: 1, installments: 2, due: "2026-12-01", amount: 5, paid: 0, open: 5, paid_on: null, method: null, situation: "overdue" }] }, "all"),
      teamReport({ count: 1, sees_sales: false, totals: { leads: 1, contacts: 0, passed: 0, received: 0, proposals: 0, won: 1, lost: 3, sales: 0, value: 0 }, lost_reasons: [], rows: [{ id: null, name: "Sem responsável", leads: 1, contacts: 0, passed: 0, received: 0, proposals: 0, won: 1, lost: 3, sales: 0, value: 0 }] })];
    for (const r of list) {
      for (const line of r.rows) assert.equal(line.cells.length, r.columns.length);
      if (r.totals) assert.equal(r.totals.length, r.columns.length);
      assert.equal(r.columns.filter((c) => c.main).length, 1);
    }
    const last = list.at(-1)!.facts.at(-1)!;
    assert.deepEqual([last.value, last.note], [0.25, "1 de 4 negociações encerradas"]);
  });
  it("por produto fica sem o frete e avisa", () => {
    const r = salesReport(sales(), "produto", links);
    has(r.totals, 95);
    has(plain(r.notes.join()), "Sem o frete, que somou R$ 5,00.");
    assert.equal(r.rows[0]!.href, undefined);
  });
  it("lista cortada avisa", () => assert.equal(salesReport(sales({ count: 1500 }), "cliente", links).notes.at(-1), "Aqui estão 2 de 1.500 linhas. O total considera todas."));
  it("o gráfico mostra também os dias sem venda, sem passar de hoje", () => {
    assert.deepEqual(salesSeries(sales(), "2026-12-01", "2026-12-04", TODAY).map((x) => x.value), [75, 0, 25, 0]);
    assert.equal(salesSeries(sales(), "2026-12-23", "2026-12-31", TODAY).length, 2);
    assert.equal(salesSeries(sales({ unit: "month" }), "2026-01-15", "2026-12-04", TODAY).length, 12);
    assert.deepEqual(salesSeries(sales({ unit: "week" }), "2026-12-01", "2026-12-20", TODAY).map((x) => x.label), ["30/11", "07/12", "14/12"]);
  });
  it("textos das células", () => {
    assert.equal(cellText("2026-12-01", "date"), "01/12/2026");
    assert.equal(plain(cellText(1234.5, "money")), "R$ 1.234,50");
    assert.equal(cellText(null, "money"), "");
    assert.equal(cellText(0.256, "percent"), "26%");
  });
  it("gera uma planilha de verdade", async () => {
    const file = await reportSheet(salesReport(sales(), "periodo", links), ["Dezembro"]);
    assert.equal(file.subarray(0, 2).toString(), "PK");
  });
});
