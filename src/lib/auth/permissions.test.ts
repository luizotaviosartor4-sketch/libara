import { test } from "node:test";
import assert from "node:assert/strict";
import { safeNextPath, visibleNav } from "./permissions.ts";

test("safeNextPath bloqueia redirecionamento externo", () => {
  assert.equal(safeNextPath("/conta/pedidos", "/"), "/conta/pedidos");
  assert.equal(safeNextPath("https://evil.com", "/"), "/");
  assert.equal(safeNextPath("//evil.com", "/"), "/");
  assert.equal(safeNextPath("/\\evil.com", "/"), "/");
  assert.equal(safeNextPath(null, "/conta"), "/conta");
});

test("menu mostra só módulos permitidos e já entregues", () => {
  const nav = visibleNav(["dashboard.view", "customers.read", "finance.read"], 1);
  assert.deepEqual(nav.map((n) => n.href), ["/admin", "/admin/clientes"]);
  const later = visibleNav(["dashboard.view", "customers.read", "finance.read"], 5);
  assert.ok(later.some((n) => n.href === "/admin/financeiro"));
  assert.ok(!later.some((n) => n.href === "/admin/crm"));
});

test("etapa 2 libera produtos e preços para quem tem permissão", () => {
  const nav = visibleNav(["products.read", "pricing.write", "orders.read"], 2);
  assert.deepEqual(nav.map((n) => n.href), ["/admin/produtos", "/admin/precos"]);
});
