"use client";

import { useState, useTransition } from "react";
import { Alert, Button, Field, inputClass } from "@/components/ui";
import { Sheet } from "@/components/ui/sheet";
import { Toast, type Notice } from "@/components/ui/toast";
import type { ActionState } from "@/lib/actions/result";
import type { LotMove, LotStatus } from "@/lib/lots";
import { deleteLotAction, moveLotAction } from "../actions";

/** Botões de situação. "stuck": o que impede o próximo passo; o botão some e o motivo aparece. */
export function LotFlow({ id, title, status, moves, canDelete, stuck }: { id: string; title: string; status: LotStatus; moves: LotMove[]; canDelete: boolean; stuck: LotStatus[] }) {
  const [open, setOpen] = useState<LotMove | null>(null);
  const [asking, setAsking] = useState(false);
  const [state, setState] = useState<ActionState>({});
  const [notice, setNotice] = useState<Notice | null>(null);
  const [pending, start] = useTransition();
  const err = state.fields ?? {};
  const approving = open?.to === "approved" && status === "review";
  const usable = moves.filter((m) => !stuck.includes(m.to));

  function send(data: FormData, inSheet: boolean) {
    start(async () => {
      const result = await moveLotAction(data).catch((): ActionState => ({ error: "Sem conexão. Nada foi alterado." }));
      start(() => {
        if (result.ok) { setOpen(null); setState({}); setNotice({ key: Date.now(), text: result.message! }); }
        else if (inSheet) setState(result);
        else setNotice({ key: Date.now(), text: result.error ?? "Não foi possível mudar.", error: true });
      });
    });
  }
  function choose(m: LotMove) {
    if (m.note) { setState({}); return setOpen(m); }
    const data = new FormData();
    data.set("id", id); data.set("from", status); data.set("to", m.to); data.set("note", "");
    send(data, false);
  }
  function remove() {
    start(async () => {
      let result: ActionState;
      try { result = await deleteLotAction(id); }
      catch (e) {
        if (String((e as { digest?: string }).digest).startsWith("NEXT_REDIRECT")) throw e;
        result = { error: "Sem conexão. Nada foi apagado." };
      }
      start(() => { setAsking(false); setNotice({ key: Date.now(), text: result?.error ?? "Rascunho apagado.", error: Boolean(result?.error) }); });
    });
  }
  return (
    <>
      <div className="mt-4 flex flex-wrap gap-2 empty:hidden">
        {usable.map((m) => <Button key={m.to} type="button" variant={m.quiet ? "ghost" : "primary"} size={m.quiet ? "sm" : "md"} disabled={pending} onClick={() => choose(m)} className={m.quiet ? undefined : "w-full"}>{m.label}</Button>)}
        {canDelete && !asking && <Button type="button" variant="ghost" size="sm" disabled={pending} onClick={() => setAsking(true)}>Apagar rascunho</Button>}
      </div>
      {asking && (
        <div className="animate-enter mt-3 flex flex-wrap items-center gap-2 text-sm text-neutral-700">
          <span className="w-full">Apagar este rascunho e os arquivos dele? Não dá para desfazer.</span>
          <Button size="sm" variant="danger" disabled={pending} onClick={remove}>{pending ? "Apagando…" : "Apagar"}</Button>
          <Button size="sm" variant="ghost" onClick={() => setAsking(false)}>Cancelar</Button>
        </div>
      )}
      {open && (
        <Sheet title={open.label} subtitle={title} onClose={() => setOpen(null)}>
          <form noValidate className="space-y-4" onSubmit={(e) => { e.preventDefault(); send(new FormData(e.currentTarget), true); }}>
            {state.error && <Alert tone="error">{state.error}</Alert>}
            <input type="hidden" name="id" value={id} /><input type="hidden" name="from" value={status} /><input type="hidden" name="to" value={open.to} />
            {approving && (
              <div>
                <label className="flex items-start gap-3 rounded-2xl bg-neutral-50 p-4 text-sm leading-relaxed text-neutral-900">
                  <input type="checkbox" name="checked" className="mt-0.5 h-5 w-5 shrink-0 accent-accent-700" aria-invalid={Boolean(err.checked)} />
                  Conferi que a mercadoria é legal, está em condição de venda e tem as certificações exigidas.
                </label>
                {err.checked && <p role="alert" className="mt-1 text-sm text-red-700">{err.checked}</p>}
              </div>
            )}
            <Field label={open.note!.label} htmlFor="note" error={err.note} hint={open.note!.hint}>
              <textarea id="note" name="note" rows={3} maxLength={1000} className={inputClass} aria-invalid={Boolean(err.note)} />
            </Field>
            <Button size="lg" className="w-full" disabled={pending}>{pending ? "Salvando…" : open.label}</Button>
          </form>
        </Sheet>
      )}
      <Toast notice={notice} onClose={() => setNotice(null)} />
    </>
  );
}
