import assert from "node:assert/strict";
import { test } from "node:test";
import { leadSchema } from "./leads";

const blank = Object.fromEntries(Object.keys(leadSchema.shape).map((k) => [k, ""]));

test("todo erro de lead tem mensagem em português", () => {
  const r = leadSchema.safeParse({ ...blank, company_name: "", state: "XX", rating: "Z", email: "x", phone: "1", whatsapp: "1", purchase_potential: "abc", segment_id: "x", owner_id: "x", contact_name: "a".repeat(200) });
  assert.ok(!r.success);
  const issues = r.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`);
  assert.equal(issues.length, 10);
  assert.deepEqual(issues.filter((m) => /invalid|expected|too |string/i.test(m)), []);
});
test("só o nome da loja é obrigatório", () => {
  assert.ok(leadSchema.safeParse({ ...blank, company_name: "Loja" }).success);
});
