import assert from "node:assert/strict";
import { test } from "node:test";
import { blocks, draft, inline, keepLinks, linksIn, redact, redactDeep } from "./text";

test("redact tira contatos e documentos, com ou sem máscara", () => {
  for (const t of ["11.222.333/0001-81", "11222333000181", "123.456.789-09", "12345678909", "(11) 98765-4321", "11 98765-4321", "11987654321", "+55 11 98765-4321", "5511987654321", "(11) 3333-4444", "11 3333-4444", "1133334444", "ana.souza@loja.com.br", "01310-100"]) {
    assert.equal(redact(`Fale com ${t} hoje`), "Fale com [removido] hoje", t);
  }
});
test("redact mantém valores, datas, códigos e quantidades", () => {
  for (const t of ["R$ 1.234.567,89", "23/12/2026", "2026-12-23", "2025-2026", "P-2026-0012", "LIB-00012", "EAN 7891234567895", "1200000", "30/60/90 dias", "R$ 12.345,00 em 3x", "12 2025"]) assert.equal(redact(t), t);
});
test("redactDeep limpa textos, tira vazios e mantém links e números", () => {
  const link = "/admin/clientes/11987654-3210-4000-8000-119876543210";
  assert.deepEqual(redactDeep({ nome: "Loja 11987654321", link, vazio: null, nada: "", itens: [{ total: 11987654321, nota: "ligar (11) 98765-4321" }] }), { nome: "Loja [removido]", link, itens: [{ total: 11987654321, nota: "ligar [removido]" }] });
});
test("keepLinks só mantém telas informadas pelo sistema", () => {
  const ok = "/admin/clientes/a1";
  assert.deepEqual(linksIn(`{"link":"${ok}","x":"/admin/pedidos?situacao=pending"}`), [ok, "/admin/pedidos?situacao=pending"]);
  assert.equal(keepLinks(`[Loja A](${ok}), [Loja B](/admin/clientes/b2) e [site](https://exemplo.test/x)`, new Set([ok])), `[Loja A](${ok}), Loja B e site`);
});
test("inline: negrito, links internos e nunca links de fora", () => {
  assert.deepEqual(inline("Veja **[Loja A](/admin/clientes/a1)** e [fora](https://exemplo.test) ou [script](javascript:alert(1))"), [
    { text: "Veja " }, { text: "Loja A", href: "/admin/clientes/a1", bold: true }, { text: " e " }, { text: "fora" }, { text: " ou " }, { text: "script" }, { text: ")" }]);
  assert.deepEqual(inline("[x](/admin/../fora//evil)"), [{ text: "x" }]);
  assert.deepEqual(inline("[x](/admin/pedidos?situacao=pending)"), [{ text: "x", href: "/admin/pedidos?situacao=pending" }]);
  assert.deepEqual(inline("[x](//evil.test/admin/)"), [{ text: "x" }]);
});
test("blocks: parágrafos, títulos, listas e mensagem", () => {
  assert.deepEqual(blocks("## Hoje\nProcure **duas** lojas:\n\n1. Loja A\n2. Loja B\n- extra\n\n```mensagem\nOi, tudo bem?\n\nAbraço\n```\nFim"), [
    { type: "title", parts: [{ text: "Hoje" }] },
    { type: "text", parts: [{ text: "Procure " }, { text: "duas", bold: true }, { text: " lojas:" }] },
    { type: "list", ordered: true, items: [[{ text: "Loja A" }], [{ text: "Loja B" }]] },
    { type: "list", ordered: false, items: [[{ text: "extra" }]] },
    { type: "message", text: "Oi, tudo bem?\n\nAbraço", open: false },
    { type: "text", parts: [{ text: "Fim" }] }]);
  assert.deepEqual(blocks("```mensagem\nOi, tu"), [{ type: "message", text: "Oi, tu", open: true }]);
  assert.deepEqual(blocks(""), []);
});

test("texto pela metade não mostra pedaço de link", () => {
  assert.equal(draft("Veja [Bella"), "Veja Bella");
  assert.equal(draft("Veja [Bella]"), "Veja Bella");
  assert.equal(draft("Veja [Bella](/admin/cli"), "Veja Bella");
  assert.equal(draft("Veja [Bella](/admin/clientes) e"), "Veja Bella e");
  assert.equal(draft("Sem link"), "Sem link");
});
