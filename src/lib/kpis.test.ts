import assert from "node:assert/strict";
import { test } from "node:test";
import { cleanValue } from "./crm/import";
import { actionPlan, approvalDrop, hoursText, kpiPeriod, leadChecks, margin, productChecks, ratio, sellThrough, syncStatus, type Access, type LeadKpis, type ProductKpis } from "./kpis";
import { kpiTargetsSchema, spendSchema } from "./validation/kpis";
import { leadSchema } from "./validation/leads";

const none = { count: 0, items: [] };
const L: LeadKpis = {
  hours: 24, inactive: 45, total: 0, before: 0, valid_doc: 0, qualified: 0, qualified_before: 0, spend: null, new_buyers: 0, buyers: 0, repeat: 0, revenue: null, orders: 0, dormant: 0, contacted: 0, contact_avg: null, proposed: 0, proposal_avg: null,
  approval: { approved: 0, rejected: 0, approved_before: 0, rejected_before: 0, pending: 0 }, sources: [], open: 0, waiting: 0, waiting_list: [], audit: { no_deal: none, repeated: none, customer: none, no_doc: none, no_owner: 0, no_next: 0 },
};
const P: ProductKpis = {
  stock: true, costs: true, crm: true, stale_days: 60, days: 90, targets: null, value: 0, orders: 0, known: 0, profit: null, abc: [], top: [], categories: [], turnover: null, idle_avg: null, with_stock: 3, lots: { published: 1, reserved: 0, sold: 0, days: null },
  stale: { count: 0, value: null, not_offered: 0 }, stale_list: [], gone: 0, gone_list: [], low: none, unshipped: none, promised: none, wrong: none, want: [], open_leads: 0, buyers: [],
};
const ALL: Access = { leads: true, writesLeads: true, customers: true, products: true, stock: true, lots: true, writesLots: true, proposals: true, spend: true, settings: true };
const ids = (l: LeadKpis | null, p: ProductKpis | null, a = ALL) => actionPlan(l, p, a).map((s) => s.id);
const waiting = { waiting: 2, open: 2, waiting_list: [{ id: "1", name: "Loja Um", hours: 50, owner: null }, { id: "2", name: "Loja Dois", hours: 40, owner: null }] };

test("períodos são meses inteiros", () => {
  assert.deepEqual([kpiPeriod("mes", "2026-12-28"), kpiPeriod("mes-passado", "2026-03-10"), kpiPeriod(undefined, "2026-01-15"), kpiPeriod("ano-passado", "2026-01-15")].map((p) => [p.from, p.to]),
    [["2026-12-01", "2026-12-28"], ["2026-02-01", "2026-02-28"], ["2025-11-01", "2026-01-15"], ["2025-01-01", "2025-12-31"]]);
  assert.equal(kpiPeriod("xx", "2026-01-15").id, "3m");
});

test("sem base não há número", () => {
  assert.equal(ratio(10, 0), null);
  assert.equal(ratio(null, 5), null);
  assert.equal(margin({ profit: null, known: 0, targets: null }), null);
  assert.equal(sellThrough(null, 5), null);
  assert.equal(sellThrough(100, null), 0);
  assert.equal(sellThrough(40, 45), 100);
  assert.equal(approvalDrop({ approved: 1, rejected: 3, approved_before: 4, rejected_before: 0, pending: 0 }), null);
});

test("margem desconta comissão e frete definidos", () => {
  assert.equal(margin({ profit: 340, known: 900, targets: { commission_pct: 5, logistics_pct: 2.5 } }), 30.3);
  assert.equal(margin({ profit: 340, known: 900, targets: null }), 37.8);
});

test("horas em palavras", () => assert.deepEqual([0.2, 1, 26, 47.9, 72].map(hoursText), ["menos de 1 hora", "1 hora", "26 horas", "48 horas", "3 dias"]));

test("status separa dessincronização de atenção", () => {
  assert.equal(syncStatus([...leadChecks(L), ...productChecks(P)]).state, "ok");
  assert.equal(syncStatus(leadChecks({ ...L, ...waiting })).state, "care");
  const s = syncStatus([...leadChecks({ ...L, ...waiting }), ...productChecks({ ...P, unshipped: { count: 1, items: [{ id: "o", number: "LB-1", name: "Loja" }] } })]);
  assert.equal(s.title, "Alerta de dessincronização");
  assert.equal(s.text, "1 conferência encontrou dados que não batem entre si. Mais 1 ponto pede atenção.");
});

test("aprovação em queda só avisa com decisões suficientes", () => {
  const c = (approval: LeadKpis["approval"]) => leadChecks({ ...L, approval }).find((x) => x.id === "approval")!;
  assert.equal(c({ approved: 3, rejected: 3, approved_before: 9, rejected_before: 1, pending: 0 }).count, 1);
  assert.equal(c({ approved: 9, rejected: 1, approved_before: 9, rejected_before: 1, pending: 0 }).count, 0);
  assert.match(c({ approved: 0, rejected: 2, approved_before: 9, rejected_before: 1, pending: 0 }).fine, /^Ainda/);
});

test("quem não vê estoque ou custo não recebe a conferência", () => {
  assert.deepEqual(productChecks({ ...P, stock: false, costs: false }), []);
  assert.deepEqual(productChecks({ ...P, promised: { count: 1, items: [{ id: "p", number: "PR-1", name: null }] } }, false).find((c) => c.id === "promised")!.links, []);
});

test("plano: até 3 ações, da que mais trava a venda para a que menos trava", () => {
  assert.deepEqual(ids(L, P), []);
  const many = { ...L, ...waiting, total: 2, audit: { ...L.audit, no_next: 2, no_doc: { count: 1, items: [{ id: "1", name: "Loja Um" }] } } };
  assert.deepEqual(ids(many, { ...P, with_stock: 0, open_leads: 2, lots: { published: 0, reserved: 0, sold: 0, days: null } }), ["waiting", "nothing", "next"]);
  assert.equal(actionPlan(many, P, ALL)[0]!.title, "Fale primeiro com Loja Um e Loja Dois");
  assert.deepEqual(ids({ ...many, waiting: 0 }, { ...P, unshipped: { count: 1, items: [] }, promised: { count: 1, items: [] } }), ["unshipped", "promised", "next"]);
});

test("plano: só o que a pessoa consegue resolver", () => {
  const off = Object.fromEntries(Object.keys(ALL).map((k) => [k, false])) as Access;
  assert.deepEqual(ids({ ...L, ...waiting }, { ...P, unshipped: { count: 1, items: [] }, gone: 1, gone_list: [{ id: "a", name: "A", unit: "un", recent: 1, class: "A" }] }, off), []);
});

test("plano: parado sem oferta é diferente de parado já oferecido", () => {
  const item = (name: string, offered: boolean) => ({ id: name, name, unit: "un", stock: 5, cost_value: 10, idle: 80, offered });
  const steps = actionPlan(null, { ...P, stale: { count: 2, value: 20, not_offered: 1 }, stale_list: [item("Caderno", false), item("Lápis", true)] }, ALL);
  assert.deepEqual(steps.map((s) => s.id), ["offer", "combo"]);
  assert.equal(steps[0]!.title, "Ofereça Caderno");
  assert.match(steps[1]!.text, /^Lápis: já foi oferecido/);
});

test("metas: vazio fica sem valor, fora da faixa é recusado", () => {
  const base = { contact_hours: "24", stale_days: "60", min_margin_pct: "", commission_pct: "2,5", logistics_pct: "0" };
  assert.deepEqual(kpiTargetsSchema.parse(base), { contact_hours: 24, stale_days: 60, min_margin_pct: null, commission_pct: 2.5, logistics_pct: 0 });
  for (const bad of [{ contact_hours: "0" }, { contact_hours: "" }, { stale_days: "3" }, { min_margin_pct: "95" }, { commission_pct: "abc" }]) assert.equal(kpiTargetsSchema.safeParse({ ...base, ...bad }).success, false, JSON.stringify(bad));
});

test("gasto com captação", () => {
  const ok = spendSchema.parse({ month: "2026-12", source: " Instagram ", amount: "1.500,50", note: "" });
  assert.deepEqual(ok, { month: "2026-12-01", source: "Instagram", amount: 1500.5, note: null });
  for (const bad of [{ month: "2026-13" }, { amount: "" }, { amount: "0" }, { source: "" }]) assert.equal(spendSchema.safeParse({ month: "2026-12", source: "Site", amount: "10", note: "", ...bad }).success, false);
});

test("CNPJ no lead: aceita vazio, confere os dígitos e recupera o zero que o Excel tirou", () => {
  const lead = (document: string) => leadSchema.shape.document.safeParse(document);
  assert.equal(lead("").data, null);
  assert.equal(lead("20.202.020/0001-52").data, "20202020000152");
  assert.equal(lead("20.202.020/0001-53").success, false);
  assert.equal(cleanValue("document", "191"), "191");
  assert.equal(cleanValue("document", "1234567000195"), "01234567000195");
});
