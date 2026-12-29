import { test } from "node:test";
import assert from "node:assert/strict";
import { ADMIN_NAV, PERMISSIONS, safeNextPath, visibleNav } from "./permissions.ts";

test("safeNextPath bloqueia redirecionamento externo", () => {
  assert.equal(safeNextPath("/conta/pedidos", "/"), "/conta/pedidos");
  assert.equal(safeNextPath("/admin/clientes?status=pending", "/"), "/admin/clientes?status=pending");
  for (const bad of ["https://evil.com", "//evil.com", "/\\evil.com", "/\t/evil.com", "/\n/evil.com"]) {
    assert.equal(safeNextPath(bad, "/"), "/", JSON.stringify(bad));
  }
  assert.equal(safeNextPath(null, "/conta"), "/conta");
});

test("menu tem os 15 módulos do LIBARA OS, os lotes, os KPIs, o WhatsApp e a captação, na ordem definida", () => {
  assert.deepEqual(ADMIN_NAV.map((n) => n.label), [
    "Dashboard", "Aquisição de lojistas", "CRM", "Funil comercial", "WhatsApp e scripts", "Captação de fornecedores", "Campanhas", "Fornecedores", "Lotes e calculadora", "Produtos e categorias",
    "Estoque", "Negociações", "Pedidos e vendas", "Distribuição", "KPIs e auditoria", "Inteligência comercial",
    "Inteligência artificial", "Equipe e tarefas", "Relatórios", "Configurações",
  ]);
  assert.equal(visibleNav(PERMISSIONS).length, 20);
});

test("menu respeita permissões e identifica módulos ainda não entregues", () => {
  const nav = visibleNav(["dashboard.view", "customers.read", "crm.read", "sales.write"], 2);
  assert.deepEqual(nav.filter((n) => n.available).map((n) => n.href), ["/admin", "/admin/aquisicao", "/admin/clientes", "/admin/funil", "/admin/equipe"]);
  assert.equal(nav.find((n) => n.href === "/admin/negociacoes")?.available, false);
  assert.ok(!nav.some((n) => n.href === "/admin/estoque"));
  assert.equal(visibleNav(["sales.write"], 3).find((n) => n.href === "/admin/negociacoes")?.available, true);
  assert.ok(!visibleNav(["crm.read", "crm.write"]).some((n) => n.href === "/admin/negociacoes"), "SDR não vê Negociações");
});

test("Configurações aparece com qualquer uma das permissões aceitas", () => {
  assert.ok(visibleNav(["segments.write"]).some((n) => n.href === "/admin/configuracoes"));
  assert.ok(!visibleNav(["crm.write"]).some((n) => n.href === "/admin/configuracoes"));
});
