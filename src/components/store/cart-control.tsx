"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { Minus, Plus, ShoppingCart, Trash2 } from "lucide-react";
import { setCartAction } from "@/app/(loja)/loja/actions";
import { Toast, type Notice } from "@/components/ui/toast";
import type { ActionState } from "@/lib/actions/result";
import { formatQty, parseQty, unitLabel } from "@/lib/products";
import { stepQty, type Buyable } from "@/lib/store";
import { cn } from "@/lib/utils/format";
import { useCartSaving } from "./store-shell";

const typed = (n: number) => String(n).replace(".", ",");

/** "Adicionar" e, depois de escolhido, − quantidade +. O número muda na hora; o servidor confirma em seguida. */
export function CartControl({ product, quantity, large }: { product: Buyable; quantity: number; large?: boolean }) {
  const [shown, setShown] = useState(quantity);
  const [text, setText] = useState<string | null>(null);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [, start] = useTransition();
  const { track } = useCartSaving();
  const saved = useRef(quantity);
  const waiting = useRef<{ timer: ReturnType<typeof setTimeout>; next: number } | null>(null);
  const sending = useRef(0);

  // O servidor respondeu (ou outra tela mudou o carrinho): vale o que está gravado.
  useEffect(() => { saved.current = quantity; if (!waiting.current && !sending.current) setShown(quantity); }, [quantity]);
  // Saiu da tela antes de enviar: envia agora.
  useEffect(() => () => { if (waiting.current) { clearTimeout(waiting.current.timer); void setCartAction(product.id, waiting.current.next).catch(() => {}); track(-1); } },
  // eslint-disable-next-line react-hooks/exhaustive-deps -- só ao desmontar
  []);

  function send(next: number) {
    waiting.current = null;
    sending.current++;
    start(async () => {
      const result = await setCartAction(product.id, next).catch((): ActionState => ({ error: "Sem conexão. Nada foi alterado." }));
      start(() => {
        sending.current--;
        track(-1);
        if (result.error) { if (!waiting.current && !sending.current) setShown(saved.current); setNotice({ key: Date.now(), text: result.error, error: true }); }
        else saved.current = next;
      });
    });
  }
  function change(next: number, wait: number) {
    if (waiting.current) clearTimeout(waiting.current.timer); else track(1);
    setShown(next);
    waiting.current = { next, timer: setTimeout(() => send(next), wait) };
  }
  function commit() {
    const n = text === null ? shown : parseQty(text);
    setText(null);
    if (n === null || Number.isNaN(n) || n === shown) return;
    change(n, 0);
  }

  const box = large ? "h-12" : "h-10";
  return (
    <>
      {shown <= 0 ? (
        <button type="button" aria-label={`Adicionar ${product.name}`} onClick={() => change(stepQty(product, 0, true), 0)}
          className={cn("btn-shine flex w-full items-center justify-center gap-2 rounded-xl bg-accent-500 text-sm font-semibold text-navy-950 transition duration-200 hover:bg-accent-400 active:scale-95", box, large && "text-base")}>
          <ShoppingCart aria-hidden className="h-[1.125rem] w-[1.125rem]" />Adicionar
        </button>
      ) : (
        <div role="group" aria-label={`Quantidade de ${product.name}`} className={cn("animate-pop flex items-center rounded-xl bg-navy-950 p-1 text-white", box)}>
          <button type="button" aria-label={stepQty(product, shown, false) ? "Diminuir" : "Tirar do carrinho"} onClick={() => change(stepQty(product, shown, false), 350)}
            className="grid h-full w-10 shrink-0 place-items-center rounded-lg transition hover:bg-white/10 active:scale-90">
            {stepQty(product, shown, false) ? <Minus aria-hidden className="h-4 w-4" /> : <Trash2 aria-hidden className="h-4 w-4" />}
          </button>
          <label className="flex min-w-0 flex-1 items-baseline justify-center gap-1 text-sm">
            <input aria-label="Quantidade" inputMode="decimal" autoComplete="off" enterKeyHint="done" value={text ?? typed(shown)} maxLength={9}
              onFocus={(e) => e.target.select()} onChange={(e) => setText(e.target.value)} onBlur={commit} onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); }}
              className="min-w-0 rounded bg-transparent text-right text-base font-semibold tabular-nums outline-none" style={{ width: `${Math.max(1, (text ?? typed(shown)).length) + 0.5}ch` }} />
            <span aria-hidden className={cn("truncate text-xs text-navy-200", !large && "max-[22rem]:hidden")}>{unitLabel(product.unit, shown)}</span>
          </label>
          <button type="button" aria-label="Aumentar" onClick={() => change(stepQty(product, shown, true), 350)}
            className="grid h-full w-10 shrink-0 place-items-center rounded-lg bg-accent-500 text-navy-950 transition hover:bg-accent-400 active:scale-90"><Plus aria-hidden className="h-4 w-4" strokeWidth={2.5} /></button>
        </div>
      )}
      <span role="status" className="sr-only">{shown > 0 ? `${formatQty(shown, product.unit)} no carrinho` : ""}</span>
      <Toast notice={notice} onClose={() => setNotice(null)} />
    </>
  );
}
