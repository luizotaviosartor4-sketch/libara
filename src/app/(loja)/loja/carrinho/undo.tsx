"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { Undo2 } from "lucide-react";
import { setCartAction } from "@/app/(loja)/loja/actions";
import { useCartSaving } from "@/components/store/store-shell";
import { buttonClass } from "@/components/ui";
import { Toast, type Notice } from "@/components/ui/toast";
import type { ActionState } from "@/lib/actions/result";

type Line = { id: string; name: string; quantity: number };
/** Tirou do carrinho sem querer: "Desfazer" devolve com a mesma quantidade, mesmo se era o último produto. */
export function UndoRemoval({ items }: { items: Line[] }) {
  const before = useRef(items);
  const [gone, setGone] = useState<Line | null>(null);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [pending, start] = useTransition();
  const { track } = useCartSaving();
  useEffect(() => {
    const now = new Set(items.map((i) => i.id));
    const out = before.current.filter((i) => !now.has(i.id));
    before.current = items;
    // Mais de um de uma vez é pedido enviado, não remoção.
    if (out.length !== 1) return;
    setGone(out[0]!);
    setNotice({ key: Date.now(), text: `${out[0]!.name} saiu do carrinho.` });
  }, [items]);
  const undo = () => {
    if (!gone) return;
    track(1);
    start(async () => {
      const r = await setCartAction(gone.id, gone.quantity).catch((): ActionState => ({ error: "Sem conexão. Tente de novo." }));
      start(() => { track(-1); setGone(r.error ? gone : null); setNotice(r.error ? { key: Date.now(), text: r.error, error: true } : null); });
    });
  };
  return (
    <Toast notice={notice} onClose={() => { setNotice(null); setGone(null); }}>
      {gone && <button type="button" disabled={pending} onClick={undo} className={buttonClass("primary", "md")}><Undo2 aria-hidden className="h-4 w-4" />{pending ? "Devolvendo…" : "Desfazer"}</button>}
    </Toast>
  );
}
