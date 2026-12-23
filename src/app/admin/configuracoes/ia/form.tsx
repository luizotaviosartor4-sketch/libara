"use client";

import { useState, useTransition } from "react";
import { Button, Card, Field, Input } from "@/components/ui";
import { Toast, type Notice } from "@/components/ui/toast";
import type { ActionState } from "@/lib/actions/result";
import { cn } from "@/lib/utils/format";
import { saveAiAction } from "../actions";

export function AiSettingsForm({ initial }: { initial: Record<string, string> }) {
  const [values, setValues] = useState(initial);
  const [fields, setFields] = useState<Record<string, string>>({});
  const [notice, setNotice] = useState<Notice | null>(null);
  const [saving, save] = useTransition();
  const set = (name: string, value: string) => { setValues((v) => ({ ...v, [name]: value })); setFields(({ [name]: _, ...rest }) => rest); };
  const on = values.on === "on", dirty = Object.keys(initial).some((k) => initial[k] !== values[k]);
  function submit(e: React.FormEvent) {
    e.preventDefault();
    const data = new FormData();
    for (const [k, v] of Object.entries(values)) data.set(k, v);
    save(async () => {
      const r: ActionState = await saveAiAction({}, data).catch(() => ({ error: "Sem conexão. Confira a internet e tente de novo." }));
      save(() => { setFields(r.fields ?? {}); if (r.error ?? r.message) setNotice({ key: Date.now(), text: (r.error ?? r.message)!, error: Boolean(r.error) }); });
    });
  }
  const number = (name: string, label: string, hint: string) => (
    <Field label={label} htmlFor={name} error={fields[name]} hint={hint}><Input id={name} name={name} inputMode="numeric" maxLength={4} value={values[name]} onChange={(e) => set(name, e.target.value)} aria-invalid={Boolean(fields[name])} className="tabular-nums" /></Field>
  );
  return (
    <Card className="p-5 sm:p-6">
      <form onSubmit={submit} noValidate className="space-y-5">
        <div className="flex items-center gap-4">
          <div className="min-w-0 flex-1"><h2 id="ai-on" className="font-semibold text-navy-950">Equipe pode perguntar</h2><p className="text-sm text-neutral-600">Desligada, ninguém pergunta e nada é gasto.</p></div>
          <button type="button" role="switch" aria-checked={on} aria-labelledby="ai-on" onClick={() => set("on", on ? "" : "on")} className={cn("relative h-7 w-12 shrink-0 rounded-full transition-colors duration-300 before:absolute before:-inset-2.5", on ? "bg-accent-600" : "bg-neutral-300")}>
            <span aria-hidden className={cn("absolute left-1 top-1 h-5 w-5 rounded-full bg-white shadow transition-transform duration-300", on && "translate-x-5")} />
          </button>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          {number("person", "Perguntas por pessoa, por dia", "De 1 a 500.")}
          {number("company", "Perguntas da empresa toda, por dia", "Quando acaba, ninguém pergunta até o dia seguinte.")}
        </div>
        <Button size="lg" className="w-full sm:w-auto" disabled={saving || !dirty}>{saving ? "Salvando…" : "Salvar"}</Button>
      </form>
      <Toast notice={notice} onClose={() => setNotice(null)} />
    </Card>
  );
}
