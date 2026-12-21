"use client";

import { startTransition, useActionState, useState } from "react";
import { Button } from "@/components/ui";
import type { ActionState } from "@/lib/actions/result";
import { rowAction } from "./actions";

type Op = "activate" | "deactivate" | "delete";

/** Editar, ativar/desativar e excluir (com confirmação) para segmentos e categorias. */
export function RowButtons({ table, id, name, active, onEdit }: {
  table: "segments" | "categories"; id: string; name: string; active: boolean; onEdit: () => void;
}) {
  const [state, action, pending] = useActionState<ActionState, FormData>(rowAction, {});
  const [confirming, setConfirming] = useState(false);

  // A operação vai no FormData de forma explícita: o React não inclui de modo
  // confiável o name/value do botão que enviou o formulário.
  function run(op: Op) {
    const data = new FormData();
    data.set("table", table);
    data.set("id", id);
    data.set("op", op);
    startTransition(() => action(data));
  }

  return (
    <div className="flex flex-col items-start gap-1 sm:items-end">
      <div className="flex flex-wrap items-center gap-1">
        {confirming ? (
          <>
            <span className="mr-1 text-sm text-neutral-700">Excluir “{name}”?</span>
            <Button type="button" size="sm" variant="danger" disabled={pending} onClick={() => run("delete")}>Excluir</Button>
            <Button type="button" size="sm" variant="ghost" onClick={() => setConfirming(false)}>Cancelar</Button>
          </>
        ) : (
          <>
            <Button type="button" size="sm" variant="ghost" onClick={onEdit} aria-label={`Editar ${name}`}>Editar</Button>
            <Button type="button" size="sm" variant="ghost" disabled={pending} onClick={() => run(active ? "deactivate" : "activate")}
              aria-label={`${active ? "Desativar" : "Ativar"} ${name}`}>{active ? "Desativar" : "Ativar"}</Button>
            <Button type="button" size="sm" variant="ghost" onClick={() => setConfirming(true)} aria-label={`Excluir ${name}`}>Excluir</Button>
          </>
        )}
      </div>
      {state.error && <p role="alert" className="text-xs font-medium text-red-700">{state.error}</p>}
    </div>
  );
}
