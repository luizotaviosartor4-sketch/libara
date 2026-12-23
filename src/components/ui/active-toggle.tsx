"use client";

import { useState, useTransition } from "react";
import { Button } from "@/components/ui";
import type { ActionState } from "@/lib/actions/result";

/** Desativar pede confirmação; reativar é direto. "noun": "fornecedor", "produto". */
export function ActiveToggle({ id, active, noun, note, action }: {
  id: string; active: boolean; noun: string; note: string; action: (id: string, active: boolean) => Promise<ActionState>;
}) {
  const [pending, start] = useTransition();
  const [asking, setAsking] = useState(false);
  const [error, setError] = useState("");
  function run() {
    setError("");
    start(async () => {
      const result = await action(id, !active).catch((): ActionState => ({ error: "Sem conexão. Nada foi alterado." }));
      start(() => { setAsking(false); if (result.error) setError(result.error); });
    });
  }
  return (
    <div className="text-sm">
      {active && asking ? (
        <div className="animate-enter space-y-3">
          <p className="text-neutral-700">{note}</p>
          <div className="flex gap-2"><Button size="sm" variant="danger" disabled={pending} onClick={run}>{pending ? "Desativando…" : "Desativar"}</Button><Button size="sm" variant="ghost" onClick={() => setAsking(false)}>Cancelar</Button></div>
        </div>
      ) : (
        <Button size="sm" variant="outline" disabled={pending} onClick={() => (active ? setAsking(true) : run())}>{active ? `Desativar ${noun}` : pending ? "Reativando…" : `Reativar ${noun}`}</Button>
      )}
      {error && <p role="alert" className="mt-2 font-medium text-red-700">{error}</p>}
    </div>
  );
}
