import assert from "node:assert/strict";
import { test } from "node:test";
import { discountOf, lineTotal, priceWithDiscount, proposalMessage, validityText } from "../proposals";
import { proposalSchema, proposalSettingsSchema } from "./proposals";

test("contas da proposta iguais às do banco", () => {
  assert.equal(lineTotal(1.005, 1), 1.01);
  assert.equal(lineTotal(7.77, 2.5), 19.43);
  assert.equal(discountOf(100, 90), 10);
  assert.equal(discountOf(100, 120), 0);
  assert.equal(discountOf(0, 0), 0);
  assert.equal(priceWithDiscount(49.9, 7), 46.41);
});
test("validade em dias corridos de Brasília", () => {
  assert.equal(validityText("2026-12-23", "2026-12-23"), "Vence hoje");
  assert.equal(validityText("2026-12-24", "2026-12-23"), "Vence amanhã");
  assert.equal(validityText("2027-01-02", "2026-12-23"), "Vale até 02/01/2027");
  assert.equal(validityText("2026-12-20", "2026-12-23"), "Venceu em 20/12/2026");
});
test("mensagem do WhatsApp", () => {
  const text = proposalMessage({ number: "PR-000001", contact: "Ana Souza", company: "LIBARA", items: [{ name: "Batom", quantity: 10, unit: "un", price: 9.5 }],
    shipping: 0, total: 95, payment: "28 dias", delivery: null, conditions: null, validUntil: "2026-12-30" });
  assert.equal(text, "Olá, Ana! Segue a proposta *PR-000001* da LIBARA:\n\n• Batom\n   10 un x R$ 9,50 = R$ 95,00\n\n*Total: R$ 95,00*\nPagamento: 28 dias\nVálida até 30/12/2026.");
});
test("proposta inválida explica o que falta, em português", () => {
  const r = proposalSchema.safeParse({ target: "", valid_until: "2020-01-01", payment_terms: "", delivery_terms: "", conditions: "", shipping_amount: "abc", items: [{ product_id: "3f2504e0-4f89-41d3-9a0c-0305e82c3301", quantity: "", unit_price: "" }] });
  const errors = Object.fromEntries(r.error!.issues.map((i) => [i.path.join("."), i.message]));
  assert.deepEqual(errors, { target: "Escolha para quem é a proposta", valid_until: "Escolha hoje ou uma data futura", shipping_amount: "Valor inválido. Exemplo: 5.000,00", "items.0.quantity": "Informe a quantidade", "items.0.unit_price": "Informe o preço" });
  assert.equal(proposalSettingsSchema.safeParse({ max_discount: "", valid_days: "7" }).data!.max_discount, null);
  assert.equal(proposalSettingsSchema.safeParse({ max_discount: "7,5%", valid_days: "7" }).data!.max_discount, 7.5);
  assert.equal(proposalSettingsSchema.safeParse({ max_discount: "abc", valid_days: "0" }).success, false);
});
