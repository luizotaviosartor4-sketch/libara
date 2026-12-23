import assert from "node:assert/strict";
import { test } from "node:test";
import { addressLines, nextStep, orderMessage, previousStep, readTerms, shortBRL, splitInstallments, STEPS } from "./orders";
import { addressSchema, confirmSchema } from "./validation/orders";

test("parcelas somam o total e os centavos vão na primeira", () => {
  assert.deepEqual(splitInstallments(100, [30, 60, 90], "2026-12-23"), [{ due_date: "2027-01-22", amount: 33.34 }, { due_date: "2027-02-21", amount: 33.33 }, { due_date: "2027-03-23", amount: 33.33 }]);
  for (const total of [0.05, 19.99, 1160, 98765.43]) for (const n of [1, 3, 7, 24]) {
    assert.equal(Math.round(splitInstallments(total, Array(n).fill(0)).reduce((s, p) => s + p.amount, 0) * 100), Math.round(total * 100));
  }
});
test("condição escrita na proposta vira sugestão", () => {
  assert.deepEqual(readTerms("28 dias no boleto"), { method: "boleto", days: [28] });
  assert.deepEqual(readTerms("Boleto 30/60/90"), { method: "boleto", days: [30, 60, 90] });
  assert.deepEqual(readTerms("Pix à vista"), { method: "pix", days: [0] });
  assert.deepEqual(readTerms("50% de entrada"), { method: null, days: [0] });
  assert.deepEqual(readTerms(null), { method: null, days: [0] });
});
test("etapas vão e voltam; retirada não passa por enviado", () => {
  for (const pickup of [false, true]) for (const s of STEPS.slice(1)) {
    if (pickup && s === "shipped") continue;
    const next = nextStep(s, pickup);
    if (next) assert.equal(previousStep(next.to, pickup), s);
  }
  assert.equal(nextStep("ready", true)?.to, "delivered");
  assert.equal(nextStep("delivered", false), null);
  assert.equal(previousStep("confirmed", false), null);
});
test("mensagem, endereço e valores curtos", () => {
  const base = { number: "LB2612-000001", contact: "Ana Lima", company: "LIBARA", pickup: false, total: 1160, items: [{ name: "Batom", quantity: "10 un" }], carrier: "Expresso", tracking: "BR1", installments: [{ due_date: "2027-01-20", amount: 1160, open: 1160 }] };
  assert.ok(orderMessage({ ...base, status: "confirmed" }).includes("Olá, Ana! Seu pedido *LB2612-000001*") && orderMessage({ ...base, status: "confirmed" }).includes("Vencimento 20/01/2027: R$ 1.160,00"));
  assert.ok(orderMessage({ ...base, status: "shipped" }).endsWith("Rastreio: BR1"));
  assert.ok(orderMessage({ ...base, pickup: true, status: "ready" }).includes("Já pode retirar"));
  assert.deepEqual(addressLines({}), []);
  assert.deepEqual([shortBRL(950), shortBRL(12345.6), shortBRL(12.5)], ["R$ 950", "R$ 12,3 mil", "R$ 12,50"]);
});
test("validação do endereço e da confirmação", () => {
  const a = { recipient: "Ana", zip_code: "01001-000", street: "Praça da Sé", number: "1", complement: "", district: "Sé", city: "São Paulo", state: "SP" };
  assert.equal(addressSchema.parse(a).zip_code, "01001000");
  assert.equal(addressSchema.safeParse({ ...a, zip_code: "123", state: "" }).error?.issues.length, 2);
  assert.equal(confirmSchema.parse({ method: "pix", installments: [{ due_date: "2026-12-23", amount: "1.160,00" }] }).installments[0]!.amount, 1160);
  assert.ok(!confirmSchema.safeParse({ method: "", installments: [{ due_date: "", amount: "0" }] }).success);
});
