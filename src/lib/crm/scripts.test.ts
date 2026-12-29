import assert from "node:assert/strict";
import { test } from "node:test";
import { fillScript, firstName, missingIn, unknownVars, waLink } from "./scripts";

test("preenche os trechos com o primeiro nome", () => {
  assert.equal(fillScript("Olá, {nome}! Aqui é {eu}. A {empresa} é de {cidade}?", { nome: "MARIA SILVA", eu: "João Souza", empresa: "Bella", cidade: "Itu" }), "Olá, Maria! Aqui é João. A Bella é de Itu?");
  assert.equal(firstName("Jô"), "Jô"); assert.equal(firstName(null), "");
});
test("sem o nome, a saudação continua natural", () => {
  assert.equal(fillScript("Olá, {nome}! Tudo bem?", {}), "Olá! Tudo bem?");
  assert.equal(fillScript("{nome}, prefere ligação?\n{nome}, posso?", { nome: " " }), "Prefere ligação?\nPosso?");
});
test("o que falta fica marcado e é encontrado antes de enviar", () => {
  const text = fillScript("A loja é de {cidade}? Fala com {nome}", { empresa: "X" });
  assert.equal(text, "A loja é de [cidade]? Fala com [nome]");
  assert.deepEqual(missingIn(text), ["[cidade]", "[nome]"]);
  assert.deepEqual(missingIn("Preço [à vista] de {valor}"), []);
  assert.deepEqual(unknownVars("Olá {nome}, {preço} e {EU}"), ["{preço}"]);
});
test("link leva o texto inteiro", () => assert.equal(waLink("https://wa.me/5511999990000", "Olá & até\nlogo"), "https://wa.me/5511999990000?text=Ol%C3%A1%20%26%20at%C3%A9%0Alogo"));
