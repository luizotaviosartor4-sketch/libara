import assert from "node:assert/strict";
import { test } from "node:test";
import { remindersFromForm, remindersToForm } from "./reminders";

test("lembretes: padrão, ida e volta", () => {
  const form = remindersToForm(null);
  assert.equal(form.deal_stalled_days, "7");
  assert.equal(form.lead_due, "on");
  const saved = remindersFromForm({ ...form, task_due: "", customer_inactive_days: " 60 " });
  assert.ok("value" in saved);
  assert.deepEqual(saved.value.task_due, { on: false });
  assert.deepEqual(saved.value.customer_inactive, { on: true, days: 60 });
  assert.equal(remindersToForm(saved.value).task_due, "");
});

test("lembretes: prazo inválido aponta o campo", () => {
  for (const bad of ["", "0", "366", "2,5", "-1", "abc"]) {
    const r = remindersFromForm({ ...remindersToForm({}), deal_stalled_days: bad });
    assert.ok("fields" in r && r.fields.deal_stalled_days, bad);
  }
});
