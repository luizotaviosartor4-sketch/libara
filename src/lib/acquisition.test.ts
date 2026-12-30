import { test } from "node:test";
import assert from "node:assert/strict";
import { campaignCode, campaignKpis, campaignLink, campaignTotals, companySide, readTags, readTrack, type CampaignRow } from "./acquisition.ts";
import { buildRows, cleanValue, csv, guessColumns, SUPPLIER_IMPORT_FIELDS, SUPPLIER_TEMPLATE } from "./crm/import.ts";
import { buyerFormSchema, campaignSchema, newSupplierLeadSchema, privacyFormSchema, supplierFormSchema, supplierRowSchema } from "./validation/acquisition.ts";

const row: CampaignRow = { id: "1", name: "A", audience: "buyer", channel: "instagram", code: "a", active: true, starts_on: null, ends_on: null, notes: null, captures: 0, leads: 4, qualified: 2, contacted: 3, meetings: 0, opportunities: 0, proposals: 0, won: 0, revenue: null, spend: null };

test("custo por lead só existe com gasto e com lead", () => {
  assert.deepEqual(campaignKpis(row), { cpl: null, cpql: null, qualifiedPct: 50, contactedPct: 75, returned: null });
  const k = campaignKpis({ ...row, spend: 200, revenue: 1000 });
  assert.deepEqual([k.cpl, k.cpql, k.returned], [50, 100, 5]);
  assert.equal(campaignKpis({ ...row, spend: 200, qualified: 0 }).cpql, null);
  assert.equal(campaignKpis({ ...row, spend: 200 }).returned, 0, "gastou e não vendeu: retorno zero, não desconhecido");
  assert.equal(campaignTotals([]), null);
  const t = campaignTotals([row, { ...row, leads: 1, spend: 10 }])!;
  assert.deepEqual([t.leads, t.spend, t.revenue], [5, 10, null]);
});

test("etiquetas, código e link da campanha", () => {
  assert.deepEqual(readTags(" feira 2027, Papelaria,papelaria ;\n"), ["feira 2027", "Papelaria"]);
  assert.equal(campaignCode("Volta às Aulas – RS!"), "volta-as-aulas-rs");
  assert.equal(campaignCode("!!!"), "");
  assert.match(campaignCode(`${"a".repeat(59)} b`), /^a{59}$/);
  assert.equal(campaignLink("https://x.com", { audience: "supplier", channel: "google", code: "galpao" }), "https://x.com/vender-estoque?utm_source=google&utm_medium=cpc&utm_campaign=galpao");
});

test("origem da visita não guarda a página inteira de onde veio", () => {
  assert.deepEqual(readTrack("?utm_campaign=x&foo=1", "https://google.com/search?q=segredo", "libara.com"), { utm_campaign: "x", referrer: "google.com" });
  assert.deepEqual(readTrack("", "https://libara.com/loja", "libara.com"), {});
  assert.deepEqual(readTrack("", "", "libara.com"), {});
});

const contact = { company_name: "Loja A", contact_name: "Ana", phone: "(11) 99999-0000", email: "", document: "", city: "", state: "", category_id: "", consent: "on" };
test("formulários públicos exigem autorização e um jeito de falar", () => {
  const f = { ...contact, products: "Mochilas", quantity: "1.500", unit: "un", asked_value: "20.000,00", condition: "new", idle_time: "6" };
  const ok = supplierFormSchema.safeParse(f);
  assert.ok(ok.success);
  assert.deepEqual([ok.data.quantity, ok.data.asked_value, ok.data.phone], [1500, 20000, "11999990000"]);
  const { consent: _c, ...without } = f;
  assert.equal(supplierFormSchema.safeParse(without).success, false);
  assert.equal(supplierFormSchema.safeParse({ ...f, phone: "" }).success, false);
  assert.equal(supplierFormSchema.safeParse({ ...f, quantity: "0" }).success, false);
  const b = buyerFormSchema.safeParse({ ...contact, products: "", budget: "", channel: "store" });
  assert.ok(b.success); assert.equal(b.data.alerts, false, "alerta só com a pessoa marcando");
});

test("pedido de privacidade: parar contato não exige nome", () => {
  assert.ok(privacyFormSchema.safeParse({ kind: "opt_out", name: "", contact: "11 99999-0000", message: "" }).success);
  assert.equal(privacyFormSchema.safeParse({ kind: "deletion", name: "", contact: "a@b.com", message: "" }).success, false);
  assert.equal(privacyFormSchema.safeParse({ kind: "opt_out", name: "", contact: "1234", message: "" }).success, false);
});

test("estoque confirmado exige dizer como; campanha não termina antes de começar", () => {
  const l = { company_name: "Fábrica", document: "", contact_name: "", phone: "", whatsapp: "", email: "", city: "", state: "", source: "", owner_id: "", notes: "", next_contact_at: "", products: "", category_id: "", quantity: "", unit: "un", asked_value: "", condition: "", idle_time: "", evidence: "unverified", evidence_note: "", tags: "a, b", legal_basis: "", contact_kind: "", obtained_on: "" };
  assert.ok(newSupplierLeadSchema.safeParse(l).success);
  assert.equal(newSupplierLeadSchema.safeParse({ ...l, evidence: "confirmed" }).success, false);
  assert.equal(newSupplierLeadSchema.safeParse({ ...l, obtained_on: "2999-01-01" }).success, false);
  assert.equal(campaignSchema.safeParse({ name: "Xy", audience: "buyer", channel: "google", starts_on: "2027-02-01", ends_on: "2027-01-01", notes: "" }).success, false);
});

test("planilha de fornecedores: colunas, linhas e CSV sem fórmula", () => {
  assert.equal(SUPPLIER_TEMPLATE.split(";").length, SUPPLIER_IMPORT_FIELDS.length);
  const sheet = [["Empresa", "WhatsApp", "UF", "Estoque"], ["Fábrica X", "+55 11 98888-0000", "São Paulo", "Cadernos"]];
  const map = guessColumns(sheet[0]!, SUPPLIER_IMPORT_FIELDS);
  assert.deepEqual(map, { company_name: 0, whatsapp: 1, state: 2, products: 3 });
  const [r] = buildRows(sheet, 0, map, cleanValue);
  assert.deepEqual(r!.values, { company_name: "Fábrica X", whatsapp: "11988880000", state: "SP", products: "Cadernos" });
  const blank = Object.fromEntries([...SUPPLIER_IMPORT_FIELDS.map((f) => f.id), "owner_id", "tags", "legal_basis", "contact_kind", "obtained_on"].map((k) => [k, ""]));
  assert.ok(supplierRowSchema.safeParse({ ...blank, ...r!.values }).success);
  assert.equal(csv([[2, '=SOMA(1)"', "ok"]]), `"2";"'=SOMA(1)""";"ok"`);
});

test("nome da empresa dá um palpite de lojista ou fornecedor", () => {
  assert.deepEqual(["Papelaria Central", "Distribuidora de Papelaria X", "Indústria de Cadernos Y", "Lojas Ponto (Atacado e Varejo)", "Loja da Ana", "Comercial RM"].map(companySide), ["buyer", "supplier", "supplier", "supplier", "buyer", null]);
});
