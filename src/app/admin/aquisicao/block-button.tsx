"use client";

import { useState, useTransition } from "react";
import { Alert, Button, Field, Input } from "@/components/ui";
import { Sheet } from "@/components/ui/sheet";
import { Toast, type Notice } from "@/components/ui/toast";
import type { ActionState } from "@/lib/actions/result";
import { setContactBlockAction } from "./contact-actions";

/** Marca quem pediu para não ser procurado, ou libera quem voltou a pedir contato. */
export function BlockButton({ entity, id, name, blocked }: { entity: "lead" | "supplier_lead"; id: string; name: string; blocked: boolean }) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState<Notice | null>(null);
  const [pending, start] = useTransition();
  function submit(event: React.FormEvent) {
    event.preventDefault();
    start(async () => {
      const r = await setContactBlockAction(entity, id, !blocked, reason).catch((): ActionState => ({ error: "Sem conexão. Nada mudou." }));
      start(() => { if (r.error) setError(r.error); else { setOpen(false); setReason(""); setNotice({ key: Date.now(), text: r.message! }); } });
    });
  }
  return (
    <>
      <Button type="button" size="sm" variant="outline" onClick={() => { setError(""); setOpen(true); }}>{blocked ? "Liberar contato" : "Não contatar mais"}</Button>
      {open && (
        <Sheet title={blocked ? "Liberar contato" : "Não contatar mais"} subtitle={name} onClose={() => setOpen(false)}>
          <form onSubmit={submit} noValidate className="space-y-4">
            <p className="text-sm leading-relaxed text-neutral-700">{blocked ? "Só libere se a própria pessoa voltou a pedir contato. Vale para todos os cadastros com o mesmo telefone ou e-mail."
              : "O sistema deixa de aceitar contatos com este telefone e e-mail, em todos os cadastros e também nas próximas planilhas."}</p>
            {error && <Alert tone="error">{error}</Alert>}
            <Field label={blocked ? "O que a pessoa disse" : "O que a pessoa pediu"} htmlFor="block-reason"><Input id="block-reason" value={reason} maxLength={300} placeholder={blocked ? "Ligou pedindo a tabela de preços" : "Pediu por WhatsApp para não receber mais mensagens"} onChange={(e) => { setReason(e.target.value); setError(""); }} /></Field>
            <Button size="lg" disabled={pending} className="w-full">{pending ? "Salvando…" : blocked ? "Liberar contato" : "Confirmar"}</Button>
          </form>
        </Sheet>
      )}
      <Toast notice={notice} onClose={() => setNotice(null)} />
    </>
  );
}
