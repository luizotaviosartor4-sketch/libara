"use client";

import { useActionState, useState } from "react";
import { Button, Input } from "@/components/ui";
import { setCustomerStatusAction, type StatusActionState } from "./actions";

export function StatusActions({ customerId, status }: { customerId: string; status: string }) {
  const [state, action, pending] = useActionState<StatusActionState, FormData>(setCustomerStatusAction, {});
  const [mode, setMode] = useState<null | "rejected" | "blocked">(null);

  if (mode) {
    return (
      <form action={action} className="flex flex-wrap items-center gap-2">
        <input type="hidden" name="customer_id" value={customerId} />
        <input type="hidden" name="status" value={mode} />
        <Input name="reason" placeholder="Motivo (obrigatório)" required className="h-8 w-56 py-1" autoFocus />
        <Button size="sm" variant="danger" disabled={pending}>Confirmar</Button>
        <Button size="sm" variant="ghost" type="button" onClick={() => setMode(null)}>Cancelar</Button>
        {state.error && <span className="text-xs text-red-600">{state.error}</span>}
      </form>
    );
  }

  return (
    <div className="flex flex-wrap items-center justify-end gap-2">
      {status !== "approved" && (
        <form action={action}>
          <input type="hidden" name="customer_id" value={customerId} />
          <input type="hidden" name="status" value="approved" />
          <Button size="sm" disabled={pending}>{status === "blocked" ? "Desbloquear" : "Aprovar"}</Button>
        </form>
      )}
      {status === "pending" && (
        <Button size="sm" variant="outline" onClick={() => setMode("rejected")}>Reprovar</Button>
      )}
      {status === "approved" && (
        <Button size="sm" variant="outline" onClick={() => setMode("blocked")}>Bloquear</Button>
      )}
      {state.error && <span className="text-xs text-red-600">{state.error}</span>}
    </div>
  );
}
