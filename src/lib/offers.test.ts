import assert from "node:assert/strict";
import { test } from "node:test";
import { belowStore, deadlineText, isAnswered, isLive, offerMessage, offerText } from "./offers";

const flat = (s: string) => s.replace(/\u00a0/g, " ");
test("texto da oferta usa a unidade certa", () => {
  assert.equal(flat(offerText(30, "par", 12)), "30 pares a R$ 12,00 cada");
  assert.equal(flat(offerText(2.5, "kg", 12)), "2,5 kg a R$ 12,00 por kg");
  assert.equal(flat(offerText(1, "un", 9.5)), "1 un a R$ 9,50 cada");
});
test("prazo da resposta", () => {
  const now = Date.parse("2027-01-10T12:00:00Z"), at = (h: number) => new Date(now + h * 3_600_000).toISOString();
  assert.equal(deadlineText(at(0.5), now), "Vale por menos de 1 hora");
  assert.equal(deadlineText(at(1.2), now), "Vale por mais 1 hora");
  assert.equal(deadlineText(at(47.9), now), "Vale por mais 47 horas");
  assert.equal(deadlineText(at(49), now), "Vale por mais 2 dias");
  assert.equal(deadlineText(at(-1), now), "Prazo encerrado");
  assert.equal(deadlineText(null, now), "Prazo encerrado");
});
test("quanto fica abaixo da loja", () => { assert.equal(belowStore(20, 15), "25% abaixo da loja"); assert.equal(belowStore(20, 20), ""); });
test("situações", () => { assert.ok(isLive("open") && isLive("counter") && !isLive("expired")); assert.ok(isAnswered("accepted") && !isAnswered("open")); });
test("mensagem de cada resposta", () => {
  const base = { contact: "Ana Souza", product: "Tênis", unit: "par", quantity: 20, price: 10, answerQuantity: 30, answerPrice: 12, note: null, deadline: "Vale por mais 2 dias", url: "https://x.test/conta/ofertas" };
  const counter = offerMessage({ ...base, situation: "counter" });
  assert.ok(counter.startsWith("Olá, Ana! Respondemos a sua oferta.") && counter.includes("Você ofereceu: 20 pares a R$ 10,00 cada") && counter.includes("*Total: R$ 360,00*") && counter.includes("https://x.test/conta/ofertas"));
  const yes = offerMessage({ ...base, situation: "accepted", answerQuantity: 20, answerPrice: 10 });
  assert.ok(yes.includes("Sua oferta foi aceita!") && !yes.includes("Você ofereceu"));
  const no = offerMessage({ ...base, situation: "refused", note: "Consigo a partir de R$ 11." });
  assert.ok(no.includes("não conseguimos fechar") && no.endsWith("Consigo a partir de R$ 11.") && !no.includes("https://"));
});
