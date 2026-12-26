import assert from "node:assert/strict";
import { test } from "node:test";
import { isPublicAddress } from "./address";
import { analyze, byPotential, instagramProfile, isSocial, leadNotes, readPage, type Place, type SiteCheck } from "./analyze";

const now = new Date("2026-12-26T12:00:00Z");
const place = (o: Partial<Place> = {}): Place => ({ id: "x", name: "Loja Teste", segment: "Lojas de roupas", city: "Criciúma", address: "Rua A, 1", phone: "(48) 3433-0000", website: null, mapsUrl: "https://maps.google.com/?cid=1", status: "open", reviews: 50, ...o });
const page = (o: Partial<Extract<SiteCheck, { kind: "page" }>> = {}): SiteCheck => ({ kind: "page", url: "https://loja.com.br/", https: true, mobile: true, year: 2026, whatsapp: true, form: true, instagram: null, ...o });

test("sem site: A com telefone e avaliações; B se faltar informação", () => {
  const a = analyze(place(), { kind: "none" }, now);
  assert.equal(a.rating, "A");
  assert.equal(a.service, "Criação de site profissional");
  assert.match(a.message!, /Loja Teste/);
  const b = analyze(place({ phone: null, reviews: 3 }), { kind: "none" }, now);
  assert.equal(b.rating, "B");
  assert.match(b.ratingWhy, /telefone.*avaliações/);
  assert.equal(analyze(place({ status: "unknown" }), { kind: "none" }, now).rating, "B");
});
test("sem necessidade identificada não recomenda serviço nem escreve mensagem", () => {
  for (const [p, site, rating] of [
    [place(), page(), "C"], [place({ status: "closed" }), { kind: "none" }, "C"],
    [place({ name: "Lojas Koerich" }), { kind: "none" }, "C"], [place(), { kind: "failed", url: "https://x.com.br" }, "B"],
  ] as [Place, SiteCheck, string][]) {
    const r = analyze(p, site, now);
    assert.deepEqual([r.rating, r.service, r.opportunity, r.message], [rating, null, null, null]);
  }
});
test("site antigo, rede social e site sem contato", () => {
  assert.match(analyze(place(), page({ mobile: false, year: 2019 }), now).opportunity!, /celular, mostra 2019/);
  assert.equal(analyze(place(), page({ year: 2024 }), now).service, null);
  assert.equal(analyze(place(), page({ whatsapp: false, form: false }), now).service, "Automação de atendimento");
  const s = analyze(place(), { kind: "social", url: "https://www.instagram.com/lojateste/" }, now);
  assert.deepEqual([s.service, s.instagram], ["Landing page", "https://www.instagram.com/lojateste/"]);
});
test("leitura da página inicial", () => {
  const r = readPage(`<html><head><meta name="viewport" content="x"></head><body><a href="https://www.instagram.com/p/abc/">post</a><a href="https://instagram.com/Loja.X?hl=pt">ig</a>
    <a href="https://wa.me/5548">zap</a><script>var y="© 2030"</script><p>&copy; 2015 - 2021 Loja</p></body></html>`, "http://loja.com.br/");
  assert.deepEqual(r, { kind: "page", url: "http://loja.com.br/", instagram: "https://www.instagram.com/loja.x/", https: false, mobile: true, year: 2021, whatsapp: true, form: false });
  assert.equal(readPage("<html></html>", "https://a.com").year, null);
  assert.equal(instagramProfile("https://www.instagram.com/reel/abc"), null);
  assert.equal(isSocial("https://notinstagram.com"), false);
});
test("ordem por potencial e anotação dentro do limite do lead", () => {
  const list = [analyze(place(), page(), now), analyze(place({ reviews: 30 }), { kind: "none" }, now), analyze(place({ reviews: 90 }), { kind: "none" }, now)].sort(byPotential);
  assert.deepEqual(list.map((p) => [p.rating, p.place.reviews]), [["A", 90], ["A", 30], ["C", 50]]);
  assert.ok(leadNotes(analyze(place({ address: "x".repeat(3000) }), { kind: "none" }, now)).length <= 2000);
});
test("endereços internos são recusados", () => {
  for (const ip of ["127.0.0.1", "10.1.2.3", "172.31.0.1", "192.168.0.1", "169.254.169.254", "100.64.0.1", "0.0.0.0", "255.255.255.255", "::1", "fd00::1", "fe80::1", "::ffff:127.0.0.1", "2002:7f00:1::", "2001:0:1::", "x"]) assert.equal(isPublicAddress(ip), false, ip);
  for (const ip of ["8.8.8.8", "172.32.0.1", "2800:3f0:4001::1", "2001:4860:4860::8888"]) assert.equal(isPublicAddress(ip), true, ip);
});
