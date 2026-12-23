"use client";

import { useState, useTransition } from "react";
import { Target } from "lucide-react";
import { Button, Input } from "@/components/ui";
import { Sheet } from "@/components/ui/sheet";
import { Toast, type Notice } from "@/components/ui/toast";
import type { ActionState } from "@/lib/actions/result";
import { parseMoney } from "@/lib/crm/leads";
import { monthName, type GoalsIntel } from "@/lib/intel";
import { formatBRL } from "@/lib/utils/format";
import { saveGoalsAction } from "./actions";

const text = (n: number | null) => (n === null ? "" : n.toLocaleString("pt-BR", { minimumFractionDigits: n % 1 ? 2 : 0 }));

export function GoalsButton({ month, company, people }: Pick<GoalsIntel, "month" | "company" | "people">) {
  const has = company.target !== null || people.some((p) => p.target !== null);
  const [open, setOpen] = useState(false);
  const [notice, setNotice] = useState<Notice | null>(null);
  return (
    <>
      <Button type="button" onClick={() => setOpen(true)}><Target aria-hidden className="h-4 w-4" />{has ? "Mudar metas" : "Definir metas"}</Button>
      {open && <GoalsSheet month={month} company={company} people={people} onClose={() => setOpen(false)} onSaved={(m) => { setOpen(false); setNotice({ key: Date.now(), text: m }); }} />}
      <Toast notice={notice} onClose={() => setNotice(null)} />
    </>
  );
}

function GoalsSheet({ month, company, people, onClose, onSaved }: Pick<GoalsIntel, "month" | "company" | "people"> & { onClose: () => void; onSaved: (message: string) => void }) {
  const [values, setValues] = useState<Record<string, string>>({ empresa: text(company.target), ...Object.fromEntries(people.map((p) => [p.id, text(p.target)])) });
  const [fields, setFields] = useState<Record<string, string>>({});
  const [error, setError] = useState("");
  const [saving, save] = useTransition();
  const sum = people.reduce((n, p) => n + (parseMoney(values[p.id] ?? "") || 0), 0);

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    save(async () => {
      const r: ActionState = await saveGoalsAction(month, values).catch(() => ({ error: "Sem conexão. Confira a internet e tente de novo." }));
      save(() => { if (r.ok) onSaved(r.message!); else { setFields((r.fields ?? {}) as Record<string, string>); setError(r.error ?? ""); } });
    });
  }
  const field = (id: string, label: string) => (
    <div key={id}>
      <label className="flex items-center gap-3 text-sm">
        <span className="min-w-0 flex-1 break-words font-medium text-neutral-900">{label}</span>
        <span className="relative w-36 shrink-0"><span aria-hidden className="pointer-events-none absolute inset-y-0 left-3 grid place-items-center text-neutral-500">R$</span>
          <Input inputMode="decimal" autoComplete="off" maxLength={16} placeholder="sem meta" value={values[id]} aria-invalid={Boolean(fields[id])} className="pl-9 text-right tabular-nums"
            onChange={(e) => { setValues((v) => ({ ...v, [id]: e.target.value })); setFields(({ [id]: _, ...rest }) => rest); }} /></span>
      </label>
      {fields[id] && <p className="mt-1 text-right text-xs font-medium text-red-600">{fields[id]}</p>}
    </div>
  );
  return (
    <Sheet title={`Metas de ${monthName(month)}`} subtitle="Total de vendas confirmadas no mês. Deixe vazio para ficar sem meta." onClose={onClose}>
      <form onSubmit={submit} noValidate className="space-y-4">
        {field("empresa", "Empresa toda")}
        {people.length > 0 && (
          <div className="space-y-3 border-t border-neutral-100 pt-4">
            {people.map((p) => field(p.id, p.name))}
            {sum > 0 && (
              <p className="flex items-center justify-between gap-3 text-sm text-neutral-600">
                <span>As pessoas somam {formatBRL(sum)}</span>
                {parseMoney(values.empresa ?? "") !== sum && <button type="button" onClick={() => { setValues((v) => ({ ...v, empresa: text(sum) })); setFields(({ empresa: _, ...rest }) => rest); }} className="-my-2 shrink-0 py-2 font-medium text-navy-950 underline">Usar na empresa</button>}
              </p>
            )}
          </div>
        )}
        {error && <p role="alert" className="text-sm font-medium text-red-600">{error}</p>}
        <Button size="lg" className="w-full" disabled={saving}>{saving ? "Salvando…" : "Salvar metas"}</Button>
      </form>
    </Sheet>
  );
}
