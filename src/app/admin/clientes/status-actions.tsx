"use client";

import { useActionState, useState } from "react";
import { Button, Input } from "@/components/ui";
import { setCustomerStatusAction, type StatusActionState } from "./actions";

export function StatusActions({ customerId, status, name }: { customerId: string; status: string; name: string }) {
  const [state, action, pending] = useActionState<StatusActionState, FormData>(setCustomerStatusAction, {});
  const [mode, setMode] = useState<null | "rejected" | "blocked">(null);
  const verb = mode === "blocked" ? "Bloquear" : "Reprovar";

  return (
    // data-pending: o cartão do cliente recua enquanto a mudança é gravada.
    <div data-pending={pending || undefined} className="space-y-2">
      {mode ? (
        <form action={action} className="animate-enter space-y-2">
          <input type="hidden" name="customer_id" value={customerId} />
          <input type="hidden" name="status" value={mode} />
          <Input name="reason" aria-label={`Motivo para ${verb.toLowerCase()} ${name}`} placeholder="Motivo (obrigatório)" required maxLength={500} autoFocus />
          <div className="flex gap-2">
            <Button variant="danger" className="flex-1" disabled={pending}>{pending ? "Salvando…" : verb}</Button>
            <Button variant="ghost" type="button" onClick={() => setMode(null)}>Cancelar</Button>
          </div>
        </form>
      ) : (
        <div className="flex gap-2">
          {status !== "approved" && (
            <form action={action} className="flex-1">
              <input type="hidden" name="customer_id" value={customerId} />
              <input type="hidden" name="status" value="approved" />
              <Button className="w-full" disabled={pending} aria-label={`${status === "blocked" ? "Desbloquear" : "Aprovar"} ${name}`}>
                {pending ? "Salvando…" : status === "blocked" ? "Desbloquear" : "Aprovar"}
              </Button>
            </form>
          )}
          {status === "pending" && <Button variant="outline" className="flex-1" onClick={() => setMode("rejected")} aria-label={`Reprovar ${name}`}>Reprovar</Button>}
          {status === "approved" && <Button variant="outline" className="flex-1" onClick={() => setMode("blocked")} aria-label={`Bloquear ${name}`}>Bloquear</Button>}
        </div>
      )}
      {state.error && <p role="alert" className="text-xs font-medium text-red-700">{state.error}</p>}
    </div>
  );
}
