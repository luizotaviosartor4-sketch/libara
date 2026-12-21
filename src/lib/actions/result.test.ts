import { test } from "node:test";
import assert from "node:assert/strict";
import { dbErrorMessage, textValues } from "./result.ts";

test("mensagens de regra de negócio passam; erros técnicos não vazam", () => {
  assert.equal(dbErrorMessage({ code: "P0001", message: "Informe o motivo da perda" }), "Informe o motivo da perda");
  assert.equal(dbErrorMessage({ code: "42501", message: "new row violates row-level security policy" }), "Você não tem permissão para esta ação.");
  assert.equal(dbErrorMessage({ code: "42501", message: "Somente o CEO" }), "Somente o CEO");
  assert.equal(dbErrorMessage({ code: "23505", message: "duplicate key" }, { "23505": "Já existe" }), "Já existe");
  const original = console.error;
  console.error = () => {};
  assert.ok(!dbErrorMessage({ code: "XX000", message: "relation secreta" }).includes("secreta"));
  console.error = original;
});

test("textValues nunca devolve senha nem campos internos do React", () => {
  const fd = new FormData();
  fd.set("email", "a@b.c"); fd.set("password", "x"); fd.set("password_confirm", "x"); fd.set("$ACTION_ID", "1");
  assert.deepEqual(textValues(fd), { email: "a@b.c" });
});
