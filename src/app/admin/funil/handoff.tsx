"use client";

import { useState, useTransition } from "react";
import { createPortal } from "react-dom";
import { Handshake, Undo2 } from "lucide-react";
import { Alert, Button, Field, inputClass, Select } from "@/components/ui";
import { Sheet } from "@/components/ui/sheet";
import { Toast, type Notice } from "@/components/ui/toast";
import type { ActionState } from "@/lib/actions/result";
import { STAFF_ROLE_LABEL, type StaffRole } from "@/lib/auth/permissions";
import { passToCloserAction, returnToSdrAction } from "./actions";

export type Closer = { id: string; name: string; role: StaffRole };
export type HandoffMode = "pass" | "return";
type Props = { mode: HandoffMode; opportunityId: string; name: string; ownerId: string | null; sdr: string | null; closers: Closer[] };

/** Passar para o closer (com resumo) ou devolver para o SDR (com motivo). */
export function HandoffSheet({ mode, opportunityId, name, ownerId, sdr, closers, onClose, onDone }: Props & { onClose: () => void; onDone: (text: string) => void }) {
  const [state, setState] = useState<ActionState>({});
  const [pending, start] = useTransition();
  const options = closers.filter((c) => c.id !== ownerId);
  const passing = mode === "pass";
  const err = state.fields ?? {};

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const closer = options.find((c) => c.id === data.get("closer_id"))?.name;
    start(async () => {
      const result = await (passing ? passToCloserAction : returnToSdrAction)(data).catch((): ActionState => ({ error: "Sem conexão. Nada foi alterado." }));
      start(() => { if (result.ok) onDone(passing ? `${name} agora está com ${closer}` : `${name} voltou para a prospecção`); else setState(result); });
    });
  }

  return (
    <Sheet title={passing ? "Passar para o closer" : "Devolver para o SDR"} subtitle={name} onClose={onClose}>
      {passing && !options.length ? (
        <Alert tone="warning" title="Ainda não há outro closer na equipe">Quem cuida da equipe cria o acesso em Equipe e tarefas, com o cargo Closer.</Alert>
      ) : (
        <form onSubmit={submit} noValidate className="space-y-4">
          {state.error && <Alert tone="error">{state.error}</Alert>}
          <input type="hidden" name="opportunity_id" value={opportunityId} />
          {passing && (
            <Field label="Closer" htmlFor="closer_id" error={err.closer_id}>
              <Select id="closer_id" name="closer_id" defaultValue={options.length === 1 ? options[0]!.id : ""} aria-invalid={Boolean(err.closer_id)}>
                <option value="" disabled>Escolha quem vai fechar</option>
                {options.map((c) => <option key={c.id} value={c.id}>{c.name}{c.role !== "closer" && ` (${STAFF_ROLE_LABEL[c.role]})`}</option>)}
              </Select>
            </Field>
          )}
          <Field label={passing ? "Resumo da conversa" : "Motivo"} htmlFor="note" error={err.note} hint={passing ? "O que a loja quer, quanto compra e quem decide." : `${sdr || "O SDR"} recebe este motivo no sino.`}>
            <textarea id="note" name="note" rows={4} maxLength={1000} className={inputClass} aria-invalid={Boolean(err.note)} />
          </Field>
          <Button size="lg" className="w-full" disabled={pending}>
            {passing ? <Handshake aria-hidden className="h-4 w-4" /> : <Undo2 aria-hidden className="h-4 w-4" />}
            {pending ? "Enviando…" : passing ? "Passar loja" : "Devolver loja"}
          </Button>
        </form>
      )}
    </Sheet>
  );
}

/** Botão da ficha do lead. Continua montado depois da passagem (mode nulo) para mostrar o aviso. */
export function HandoffButton({ variant, mode, ...props }: Omit<Props, "mode"> & { mode: HandoffMode | null; variant: "primary" | "outlineInverted" }) {
  const [open, setOpen] = useState(false);
  const [notice, setNotice] = useState<Notice | null>(null);
  return (
    <>
      {mode && <Button type="button" variant={variant} onClick={() => setOpen(true)}>{mode === "pass" ? "Passar para o closer" : "Devolver para o SDR"}</Button>}
      {mode && open && <HandoffSheet {...props} mode={mode} onClose={() => setOpen(false)} onDone={(text) => { setOpen(false); setNotice({ key: Date.now(), text }); }} />}
      {/* Fora do topo da página, que recorta e anima o que está dentro dele. */}
      {notice && createPortal(<Toast notice={notice} onClose={() => setNotice(null)} />, document.body)}
    </>
  );
}
