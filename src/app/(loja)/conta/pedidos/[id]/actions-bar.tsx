"use client";

import { useState, useTransition } from "react";
import { RotateCcw, X } from "lucide-react";
import { cancelMyOrderAction, repeatOrderAction } from "@/app/(loja)/loja/actions";
import { Button, buttonClass } from "@/components/ui";
import { Sheet } from "@/components/ui/sheet";
import { Toast, type Notice } from "@/components/ui/toast";
import type { ActionState } from "@/lib/actions/result";

export function MyOrderActions({ id, canRepeat, canCancel }: { id: string; canRepeat: boolean; canCancel: boolean }) {
  const [asking, setAsking] = useState(false);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [pending, start] = useTransition();
  const run = (call: () => Promise<ActionState>) => start(async () => {
    const r = await call().catch((e): ActionState => {
      if (String((e as { digest?: string })?.digest).startsWith("NEXT_REDIRECT")) throw e;
      return { error: "Sem conexão. Tente de novo." };
    });
    start(() => { setAsking(false); if (r) setNotice({ key: Date.now(), text: r.error ?? r.message!, error: Boolean(r.error) }); });
  });
  return (
    <>
      {canRepeat && <button type="button" disabled={pending} onClick={() => run(() => repeatOrderAction(id))} className={buttonClass("primary", "lg", "text-sm")}><RotateCcw aria-hidden className="h-[1.125rem] w-[1.125rem]" />Comprar de novo</button>}
      {canCancel && <button type="button" disabled={pending} onClick={() => setAsking(true)} className={buttonClass("outlineInverted", "lg", "text-sm")}><X aria-hidden className="h-[1.125rem] w-[1.125rem]" />Cancelar pedido</button>}
      {asking && (
        <Sheet title="Cancelar o pedido?" onClose={() => setAsking(false)}>
          <p className="text-sm text-neutral-700">A mercadoria reservada para você volta para a loja.</p>
          <Button type="button" size="lg" variant="danger" className="mt-5 w-full" disabled={pending} onClick={() => run(() => cancelMyOrderAction(id))}>{pending ? "Cancelando…" : "Cancelar pedido"}</Button>
        </Sheet>
      )}
      <Toast notice={notice} onClose={() => setNotice(null)} />
    </>
  );
}
