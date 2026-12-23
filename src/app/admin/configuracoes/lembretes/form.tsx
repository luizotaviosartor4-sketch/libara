"use client";

import { useState, useTransition } from "react";
import { BellRing, CalendarClock, ClipboardList, Hourglass, Receipt, UserRoundX, type LucideIcon } from "lucide-react";
import { Button, Card, Input } from "@/components/ui";
import { Toast, type Notice } from "@/components/ui/toast";
import type { ActionState } from "@/lib/actions/result";
import { REMINDERS } from "@/lib/reminders";
import { cn } from "@/lib/utils/format";
import { checkRemindersAction, saveRemindersAction } from "../actions";

const ICONS: Record<string, LucideIcon> = { lead_due: BellRing, deal_stalled: Hourglass, proposal_expiring: CalendarClock, customer_inactive: UserRoundX, bill_overdue: Receipt, task_due: ClipboardList };
const offline = (): ActionState => ({ error: "Sem conexão. Confira a internet e tente de novo." });

export function RemindersForm({ initial, last }: { initial: Record<string, string>; last: string }) {
  const [values, setValues] = useState(initial);
  const [fields, setFields] = useState<Record<string, string>>({});
  const [notice, setNotice] = useState<Notice | null>(null);
  const [saving, save] = useTransition();
  const [checking, check] = useTransition();
  const set = (name: string, value: string) => { setValues((v) => ({ ...v, [name]: value })); setFields(({ [name]: _, ...rest }) => rest); };
  const say = (r: ActionState) => { if (r.error ?? r.message) setNotice({ key: Date.now(), text: (r.error ?? r.message)!, error: Boolean(r.error) }); };
  const dirty = Object.keys(initial).some((k) => initial[k] !== values[k]);

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const data = new FormData();
    for (const [k, v] of Object.entries(values)) data.set(k, v);
    save(async () => { const r = await saveRemindersAction({}, data).catch(offline); save(() => { setFields((r.fields ?? {}) as Record<string, string>); say(r); }); });
  }
  return (
    <div className="max-w-3xl space-y-5">
      <Card className="p-5 sm:p-6">
        <h2 className="font-semibold text-navy-950">Avisos no sino, todo dia às 8h</h2>
        <p className="mt-1 text-sm text-neutral-600">O sistema confere os prazos e avisa a pessoa certa. Nada é enviado aos clientes. Sem responsável, o aviso vai para quem coordena.</p>
        <form onSubmit={submit} noValidate>
          <ul className="stagger-list mt-4 divide-y divide-neutral-100">
            {REMINDERS.map((r) => {
              const Icon = ICONS[r.id]!, on = values[r.id] === "on", error = fields[`${r.id}_days`];
              return (
                <li key={r.id} className="flex items-start gap-3 py-4">
                  <span aria-hidden className={cn("mt-0.5 grid h-9 w-9 shrink-0 place-items-center rounded-xl transition-colors duration-300", on ? "bg-accent-500 text-navy-950" : "bg-neutral-100 text-neutral-500")}><Icon className="h-[1.125rem] w-[1.125rem]" /></span>
                  <div className="min-w-0 flex-1 text-sm">
                    <p id={`${r.id}-label`} className="font-medium text-navy-950">{r.label}</p>
                    <p className="text-neutral-600">{r.text}</p>
                    <p className="text-xs text-neutral-600">Avisa: {r.who.toLowerCase()}</p>
                    {"days" in r && on && (
                      <div className="animate-enter mt-2">
                        <label className="flex items-center gap-2 text-neutral-800"><span className="w-20 shrink-0"><Input name={`${r.id}_days`} inputMode="numeric" maxLength={3} value={values[`${r.id}_days`]} onChange={(e) => set(`${r.id}_days`, e.target.value)} aria-invalid={Boolean(error)} aria-label={`${r.label}: ${r.unit}`} className="text-center tabular-nums" /></span>{r.unit}</label>
                        {error && <p className="mt-1 text-xs font-medium text-red-600">{error}</p>}
                      </div>
                    )}
                  </div>
                  <button type="button" role="switch" aria-checked={on} aria-labelledby={`${r.id}-label`} onClick={() => set(r.id, on ? "" : "on")} className={cn("relative mt-1 h-7 w-12 shrink-0 rounded-full transition-colors duration-300 before:absolute before:-inset-2.5", on ? "bg-accent-600" : "bg-neutral-300")}>
                    <span aria-hidden className={cn("absolute left-1 top-1 h-5 w-5 rounded-full bg-white shadow transition-transform duration-300", on && "translate-x-5")} />
                  </button>
                </li>
              );
            })}
          </ul>
          <Button size="lg" className="mt-2 w-full sm:w-auto" disabled={saving || !dirty}>{saving ? "Salvando…" : "Salvar lembretes"}</Button>
        </form>
      </Card>
      <Card className="flex flex-wrap items-center justify-between gap-3 p-5 text-sm">
        <p className="min-w-0 text-neutral-700">{last}</p>
        <Button type="button" variant="outline" disabled={checking || dirty} onClick={() => check(async () => { const r = await checkRemindersAction().catch(offline); check(() => say(r)); })}>{checking ? "Conferindo…" : "Conferir agora"}</Button>
        {dirty && <p className="w-full text-xs text-neutral-600">Salve as mudanças antes de conferir.</p>}
      </Card>
      <Toast notice={notice} onClose={() => setNotice(null)} />
    </div>
  );
}
