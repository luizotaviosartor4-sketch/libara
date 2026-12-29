"use client";

import { useState, useTransition } from "react";
import { Alert, Button, Field, Input, inputClass, Select } from "@/components/ui";
import { Sheet } from "@/components/ui/sheet";
import { Toast, type Notice } from "@/components/ui/toast";
import type { ActionState } from "@/lib/actions/result";
import { answerRequestAction, eraseContactAction, saveRetentionAction } from "./actions";

const OFFLINE: ActionState = { error: "Sem conexão. Nada mudou." };

export function AnswerButton({ id }: { id: string }) {
  const [open, setOpen] = useState(false);
  const [status, setStatus] = useState<"done" | "refused">("done");
  const [answer, setAnswer] = useState("");
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  function submit(event: React.FormEvent) {
    event.preventDefault();
    start(async () => {
      const r = await answerRequestAction(id, status, answer).catch(() => OFFLINE);
      start(() => { if (r.error) setError(r.error); else setOpen(false); });
    });
  }
  return (
    <>
      <Button type="button" size="sm" onClick={() => { setError(""); setOpen(true); }}>Encerrar pedido</Button>
      {open && (
        <Sheet title="Encerrar pedido" onClose={() => setOpen(false)}>
          <form onSubmit={submit} noValidate className="space-y-4">
            <p className="text-sm text-neutral-700">O sistema não envia a resposta. Fale com a pessoa pelo contato que ela informou e registre aqui.</p>
            {error && <Alert tone="error">{error}</Alert>}
            <Field label="Resultado" htmlFor={`s-${id}`}><Select id={`s-${id}`} value={status} onChange={(e) => setStatus(e.target.value as "done" | "refused")}><option value="done">Atendido</option><option value="refused">Não foi possível atender</option></Select></Field>
            <Field label="O que foi feito" htmlFor={`a-${id}`}><textarea id={`a-${id}`} rows={3} maxLength={1000} value={answer} onChange={(e) => { setAnswer(e.target.value); setError(""); }} className={inputClass} /></Field>
            <Button size="lg" disabled={pending} className="w-full">{pending ? "Salvando…" : "Encerrar"}</Button>
          </form>
        </Sheet>
      )}
    </>
  );
}

export function EraseButton({ entity, id, name }: { entity: "lead" | "supplier_lead"; id: string; name: string }) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  function submit(event: React.FormEvent) {
    event.preventDefault();
    start(async () => {
      const r = await eraseContactAction(entity, id, reason).catch(() => OFFLINE);
      start(() => { if (r.error) setError(r.error); else setOpen(false); });
    });
  }
  return (
    <>
      <Button type="button" size="sm" variant="outline" onClick={() => { setError(""); setOpen(true); }}>Apagar dados</Button>
      {open && (
        <Sheet title="Apagar dados da pessoa" subtitle={name} onClose={() => setOpen(false)}>
          <form onSubmit={submit} noValidate className="space-y-4">
            <Alert tone="warning" title="Não dá para desfazer">Nome, telefone, e-mail, observações e o texto dos contatos somem de vez. O telefone e o e-mail entram na lista de não contatar.</Alert>
            {error && <Alert tone="error">{error}</Alert>}
            <Field label="Motivo" htmlFor={`e-${id}`}><Input id={`e-${id}`} maxLength={300} value={reason} placeholder="Pedido da própria pessoa" onChange={(e) => { setReason(e.target.value); setError(""); }} /></Field>
            <Button size="lg" variant="danger" disabled={pending} className="w-full">{pending ? "Apagando…" : "Apagar de vez"}</Button>
          </form>
        </Sheet>
      )}
    </>
  );
}

export function RetentionForm({ months }: { months: number }) {
  const [state, setState] = useState<ActionState>({});
  const [notice, setNotice] = useState<Notice | null>(null);
  const [pending, start] = useTransition();
  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    start(async () => {
      const r = await saveRetentionAction(data).catch(() => OFFLINE);
      start(() => { setState(r); if (r.ok) setNotice({ key: Date.now(), text: r.message! }); });
    });
  }
  return (
    <form onSubmit={submit} noValidate className="mt-4 space-y-3">
      {state.error && <Alert tone="error">{state.error}</Alert>}
      <Field label="Revisar contatos parados há (meses)" htmlFor="retention_months" error={state.fields?.retention_months}><Input id="retention_months" name="retention_months" inputMode="numeric" maxLength={3} defaultValue={months} className="max-w-32" /></Field>
      <Button disabled={pending} variant="outline">{pending ? "Salvando…" : "Salvar"}</Button>
      <Toast notice={notice} onClose={() => setNotice(null)} />
    </form>
  );
}
