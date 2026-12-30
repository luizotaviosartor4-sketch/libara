import assert from "node:assert/strict";
import { test } from "node:test";
import { placeBlocked, readCities, rulesOf } from "./resale";

test("cidades: jeitos comuns de escrever", () => {
  assert.deepEqual(readCities("Caxias do Sul/RS, Joinville - SC; São  Paulo (SP)\nItapecerica-Mirim/sp"), { cities: ["Caxias do Sul/RS", "Joinville/SC", "São Paulo/SP", "Itapecerica-Mirim/SP"], bad: [] });
  assert.deepEqual(readCities(" "), { cities: [], bad: [] });
});
test("cidades: repetida entra uma vez; sem estado ou estado que não existe é recusada", () => {
  assert.deepEqual(readCities("Bento Gonçalves/RS, bento goncalves/rs"), { cities: ["Bento Gonçalves/RS"], bad: [] });
  assert.deepEqual(readCities("Caxias do Sul, Foz/XX, Porto Alegre/RS"), { cities: ["Porto Alegre/RS"], bad: ["Caxias do Sul", "Foz/XX"] });
});
test("lugar proibido", () => {
  const r = { blocked_states: ["PR"], blocked_cities: ["Bento Gonçalves/RS"] };
  assert.deepEqual([placeBlocked(r, "Curitiba", "PR"), placeBlocked(r, "BENTO GONCALVES", "RS"), placeBlocked(r, "Caxias do Sul", "RS"), placeBlocked(r, "Bento Gonçalves", null), placeBlocked(r, null, "RS")], [true, true, false, false, false]);
});
test("regras do carrinho sem repetir", () => {
  assert.deepEqual(rulesOf([{ resale_rule: "A" }, { resale_rule: null }, { resale_rule: "B" }, { resale_rule: "A" }]), ["A", "B"]);
});
