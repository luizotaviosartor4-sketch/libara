import assert from "node:assert/strict";
import { test } from "node:test";
import { blocks, byFit, matchBuyer, wants, type Buyer, type Offer } from "./match";
import { excluded, median, reference, type MarketPrice } from "./prices";
import { bandOf, DEFAULT_WEIGHTS, readWeights, scale, scoreLot, type ScoreInput } from "./score";

const TODAY = "2027-01-10";
const price = (p: Partial<MarketPrice> = {}): MarketPrice => ({ audience: "consumer", equivalent: true, seller: "A", price: 100, pack_qty: 1, condition: "new", observed_on: "2027-01-05", ...p });
const three = (v: number, audience: "consumer" | "reseller" = "consumer") => reference(["A", "B", "C"].map((seller) => price({ seller, price: v, audience })), audience, "new", TODAY);

test("mediana e escala", () => {
  assert.equal(median([3, 1, 2]), 2);
  assert.equal(median([4, 1, 2, 3]), 2.5);
  assert.deepEqual([scale(20, 0, 40), scale(105, 180, 30), scale(500, 0, 40), scale(-1, 0, 40)], [50, 50, 100, 0]);
});
test("preços: só o mesmo produto, na mesma condição e recente", () => {
  assert.equal(excluded(price(), "new", TODAY), null);
  assert.equal(excluded(price({ condition: "discontinued" }), "new", TODAY), null);
  assert.match(excluded(price({ equivalent: false }), "new", TODAY)!, /parecido/);
  assert.match(excluded(price({ condition: "used" }), "new", TODAY)!, /condição/);
  assert.match(excluded(price({ observed_on: "2026-10-01" }), "new", TODAY)!, /90 dias/);
  assert.equal(excluded(price({ observed_on: "2026-10-12" }), "new", TODAY), null, "90 dias exatos ainda valem");
  assert.match(excluded(price(), null, TODAY)!, /sem condição/);
});
test("referência: por unidade, um preço por vendedor e mínimo de 3 vendedores", () => {
  assert.equal(reference([], "consumer", "new", TODAY), null);
  const two = reference([price(), price({ seller: "b", price: 120 })], "consumer", "new", TODAY)!;
  assert.deepEqual([two.sources, two.reliable], [2, false]);
  const r = reference([price({ price: 1200, pack_qty: 12 }), price({ seller: "B", price: 80 }), price({ seller: " b ", price: 60, observed_on: "2026-12-01" }), price({ seller: "C", price: 150 }), price({ seller: "D", price: 1, audience: "reseller" })], "consumer", "new", TODAY)!;
  assert.deepEqual([r.sources, r.prices, r.reliable, r.median, r.min, r.max, r.latest], [3, 4, true, 100, 80, 150, "2027-01-05"]);
});

const lot: ScoreInput = {
  quantity: 100, asking_price: 40, min_order_qty: 20, condition: "new", evidence: "confirmed", description: "x", brand: "M", gtin: null, photos: 1, documents: 1,
  freight: "supplier", payment_terms: "30 dias", available_until: "2027-03-10", expires_on: null, blockers: [], today: TODAY,
  simulation: { contributionPct: 20, turnoverDays: 105, taxesMissing: false }, consumer: three(100), reseller: three(50, "reseller"), interested: 5,
};
test("nota: média ponderada conferida à mão", () => {
  // sobra 50×25 + preço 20% abaixo → 75×20 + demanda 100×20 + giro 50×15 + 100×10 + 100×10 = 7500
  const s = scoreLot(lot);
  assert.deepEqual([s.score, s.band, s.coverage, s.alerts.length, s.missing.length], [75, "good", 100, 0, 0]);
});
test("nota: sem dado essencial ou com pouca cobertura, não avalia", () => {
  const noSim = scoreLot({ ...lot, simulation: null });
  assert.deepEqual([noSim.score, noSim.coverage], [null, 60]);
  assert.match(noSim.missing.join(), /simulação/);
  const noRef = scoreLot({ ...lot, consumer: null, reseller: null });
  assert.equal(noRef.score, null);
  assert.match(noRef.missing.join(), /Sem referência confiável/);
  assert.equal(scoreLot({ ...lot, interested: null, freight: null, simulation: { ...lot.simulation!, turnoverDays: null } }).score, null, "55% de cobertura é pouco");
});
test("nota: o que falta não vira zero, e zero loja interessada é zero", () => {
  assert.equal(scoreLot({ ...lot, interested: null }).score, 69, "(7500 − 2000) ÷ 80");
  assert.equal(scoreLot({ ...lot, interested: 0 }).score, 55);
});
test("nota: alertas vêm antes", () => {
  assert.match(scoreLot({ ...lot, simulation: { ...lot.simulation!, contributionPct: -2 } }).alerts.join(), /prejuízo/);
  const s = scoreLot({ ...lot, expires_on: "2027-02-09" });
  assert.equal(s.score, null);
  assert.match(s.alerts.join(), /Vence em 30 dias, antes dos 105/);
  assert.deepEqual(scoreLot({ ...lot, blockers: ["Há um impedimento legal"] }).alerts, ["Há um impedimento legal."]);
});
test("nota: sem atacado, usa o consumidor e avisa", () => {
  const s = scoreLot({ ...lot, reseller: null });
  assert.equal(s.factors.find((f) => f.factor === "price")!.value, 100);
  assert.match(s.cautions.join(), /consumidor/);
});
test("nota: pesos do banco", () => {
  assert.deepEqual(readWeights(null), DEFAULT_WEIGHTS);
  assert.deepEqual(readWeights({ ...DEFAULT_WEIGHTS, price: 30 }), DEFAULT_WEIGHTS, "soma 110 volta ao padrão");
  const w = { contribution: 100, price: 0, demand: 0, turnover: 0, quality: 0, logistics: 0 };
  assert.deepEqual(readWeights(w), w);
  assert.equal(scoreLot({ ...lot, consumer: null, reseller: null }, w).score, 50, "peso zero não é exigido");
  assert.deepEqual([80, 79, 60, 59, 40, 39].map(bandOf), ["priority", "good", "good", "review", "review", "low"]);
});

const offer: Offer = { categoryPath: ["tenis", "calcados"], quantity: 100, asking_price: 40, min_order_qty: 20, condition: "new", state: "SP", freight: "supplier", payment_terms: null, restrictions: null, blocked_channels: [], blocked_states: [], blocked_cities: [], resale_rule: null, evidence: "confirmed", contributionPct: 30, turnoverDays: 60 };
const buyer: Buyer = { category_ids: ["calcados"], conditions: ["new"], states: ["SP"], budget: 5000, min_quantity: 50, city: "Campinas", state: "SP", channels: ["store"], target_margin_pct: 25, max_turnover_days: 90, freight: "supplier", payment_terms: null };
test("combinação: tudo certo", () => {
  const m = matchBuyer(offer, buyer);
  assert.deepEqual([m.blocked, m.fit, m.coverage, m.hard, m.check], [[], 100, 100, [], []]);
  assert.equal(m.good.length, 6);
});
test("combinação: cada regra eliminatória", () => {
  assert.match(blocks({ ...offer, categoryPath: ["bebidas"] }, buyer)[0]!, /categoria/);
  assert.match(blocks({ ...offer, condition: "used" }, buyer)[0]!, /Não aceita “usado”/);
  assert.match(blocks({ ...offer, state: "BA" }, buyer)[0]!, /BA/);
  assert.match(blocks({ ...offer, quantity: 49 }, buyer)[0]!, /pelo menos 50/);
  assert.match(blocks(offer, { ...buyer, budget: 799 })[0]!, /800,00/);
  assert.deepEqual(blocks(offer, { ...buyer, budget: 800 }), [], "exatamente o orçamento passa");
  assert.equal(matchBuyer({ ...offer, state: "BA" }, buyer).fit, null);
});
test("combinação: regra de revenda do fornecedor", () => {
  const rule = { ...offer, resale_rule: "Não pode ser revendido em marketplace." };
  assert.match(blocks({ ...offer, blocked_states: ["SP"] }, buyer)[0]!, /vender em Campinas\/SP/);
  assert.match(blocks({ ...offer, blocked_cities: ["CAMPINAS/SP"] }, buyer)[0]!, /Campinas/);
  assert.match(blocks({ ...offer, blocked_channels: ["store", "site"] }, buyer)[0]!, /onde ela vende/);
  assert.deepEqual(blocks({ ...rule, blocked_channels: ["marketplace"] }, { ...buyer, channels: ["store", "marketplace"] }), [], "vende também onde pode: segue, com a regra a combinar");
  assert.deepEqual(blocks({ ...offer, blocked_channels: ["store"], blocked_cities: ["Campinas/SP"] }, { ...buyer, channels: [], city: null }), [], "o que não se sabe não elimina");
  assert.match(matchBuyer(rule, buyer).check.join(), /marketplace\. A loja vende em: loja física/);
});
test("combinação: o que não foi informado não elimina, vira pergunta", () => {
  const empty: Buyer = { category_ids: [], conditions: [], states: [], budget: null, min_quantity: null, city: null, state: null, channels: [], target_margin_pct: null, max_turnover_days: null, freight: null, payment_terms: null };
  const m = matchBuyer(offer, empty);
  assert.deepEqual([m.blocked, m.fit, m.coverage, m.check.length], [[], null, 0, 6]);
  assert.equal(wants(offer, empty), false, "perfil vazio não conta como interesse");
  assert.equal(wants(offer, buyer), true);
});
test("combinação: dificuldades aparecem e baixam a nota", () => {
  const m = matchBuyer({ ...offer, freight: "buyer", contributionPct: 5, turnoverDays: 180 }, { ...buyer, states: [], state: "PR" });
  assert.equal(m.hard.length, 4);
  assert.ok(m.fit! < 60);
  const c = matchBuyer({ ...offer, evidence: "possible", restrictions: "Não vender em site" }, buyer);
  assert.match(c.check.join(), /confirmado.*Não vender em site\. A loja vende em: loja física/);
});
test("combinação: ordem", () => {
  const m = (fit: number | null, coverage: number, blocked: string[] = []) => ({ blocked, fit, coverage, good: [], hard: [], check: [] });
  const list = [m(null, 80, ["x"]), m(null, 40), m(70, 60), m(90, 50), m(70, 100)].sort(byFit);
  assert.deepEqual(list.map((x) => [x.fit, x.coverage]), [[90, 50], [70, 100], [70, 60], [null, 40], [null, 80]]);
});
