"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { Minus, Plus, ShoppingCart, Trash2 } from "lucide-react";
import { setCartAction } from "@/app/(loja)/loja/actions";
import { buzz } from "@/components/ui/buzz";
import { Toast, type Notice } from "@/components/ui/toast";
import type { ActionState } from "@/lib/actions/result";
import { formatQty, parseQty, unitLabel } from "@/lib/products";
import { quickQty, stepAbove, stepQty, type Buyable, type Tier } from "@/lib/store";
import { cn, formatBRL } from "@/lib/utils/format";
import { useCartSaving } from "./store-shell";

const typed = (n: number) => String(n).replace(".", ",");

/** "Adicionar" e, depois de escolhido, − quantidade +. O número muda na hora; o servidor confirma em seguida. */
export function CartControl({ product, quantity, large, tiers = [] }: { product: Buyable; quantity: number; large?: boolean; /** "Leve mais, pague menos" */ tiers?: Tier[] }) {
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
        if (result.error) { if (!waiting.current && !sending.current) setShown(saved.current); buzz("error"); setNotice({ key: Date.now(), text: result.error, error: true }); }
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

  const box = large ? "h-14" : "h-11";
  return (
    <>
      {shown <= 0 ? (
        <button type="button" aria-label={`Adicionar ${product.name}`} onClick={() => { buzz("done"); change(stepQty(product, 0, true), 0); }}
          className={cn("btn-shine flex w-full items-center justify-center gap-2 rounded-xl bg-accent-500 text-sm font-semibold text-navy-950 transition duration-200 hover:bg-accent-400 active:scale-95", box, large && "text-base")}>
          <ShoppingCart aria-hidden className="h-[1.125rem] w-[1.125rem]" />Adicionar
        </button>
      ) : (
        <div role="group" aria-label={`Quantidade de ${product.name}`} className={cn("animate-pop flex items-center rounded-xl bg-navy-950 p-1 text-white [--hit:-0.25rem_0px]", box)}>
          <button type="button" aria-label={stepQty(product, shown, false) ? "Diminuir" : "Tirar do carrinho"} onClick={() => change(stepQty(product, shown, false), 350)}
            className="hit grid h-full w-11 shrink-0 place-items-center rounded-lg transition hover:bg-white/10 active:scale-90">
            {stepQty(product, shown, false) ? <Minus aria-hidden className="h-4 w-4" /> : <Trash2 aria-hidden className="h-4 w-4" />}
          </button>
          <label className="hit flex h-full min-w-0 flex-1 cursor-text items-center justify-center gap-1 text-sm">
            <input aria-label="Quantidade" inputMode="decimal" autoComplete="off" enterKeyHint="done" value={text ?? typed(shown)} maxLength={9}
              onFocus={(e) => e.target.select()} onChange={(e) => setText(e.target.value)} onBlur={commit} onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); }}
              className="min-w-0 rounded bg-transparent text-right text-base font-semibold tabular-nums outline-none" style={{ width: `${Math.max(1, (text ?? typed(shown)).length) + 0.5}ch` }} />
            <span aria-hidden className={cn("truncate text-xs text-navy-200", !large && "max-[22rem]:hidden")}>{unitLabel(product.unit, shown)}</span>
          </label>
          <button type="button" aria-label="Aumentar" onClick={() => change(stepQty(product, shown, true), 350)}
            className="hit grid h-full w-11 shrink-0 place-items-center rounded-lg bg-accent-500 text-navy-950 transition hover:bg-accent-400 active:scale-90"><Plus aria-hidden className="h-4 w-4" strokeWidth={2.5} /></button>
        </div>
      )}
      {tiers.length > 0 && (
        <div role="group" aria-label="Leve mais, pague menos" className="rounded-xl bg-accent-50 p-3">
          <p aria-hidden className="text-sm font-semibold text-navy-950">Leve mais, pague menos</p>
          <div className="mt-2 grid gap-1.5">
            {tiers.map((t) => {
              const to = stepAbove(product, t.quantity);
              const on = shown >= t.quantity && !tiers.some((x) => x.quantity > t.quantity && shown >= x.quantity);
              return (
                <button key={t.quantity} type="button" aria-pressed={on} onClick={() => to !== shown && change(to, 0)}
                  className={cn("flex min-h-11 items-center justify-between gap-3 rounded-lg px-3 text-sm transition active:scale-[0.98]", on ? "bg-navy-950 text-white" : "bg-white text-neutral-800 ring-1 ring-inset ring-neutral-200")}>
                  <span>{formatQty(t.quantity, product.unit)} ou mais</span><span className={cn("font-semibold tabular-nums", on && "text-accent-500")}>{formatBRL(t.price)} cada</span>
                </button>
              );
            })}
          </div>
        </div>
      )}
      {large && shown > 0 && (
        <div role="group" aria-label="Quantidades prontas" className="animate-enter grid grid-cols-4 gap-2">
          {quickQty(product).map((n) => (
            <button key={n} type="button" aria-pressed={n === shown} onClick={() => n !== shown && change(n, 0)}
              className={cn("min-h-11 rounded-xl text-sm font-semibold tabular-nums ring-1 ring-inset transition active:scale-95", n === shown ? "bg-accent-50 text-navy-950 ring-2 ring-accent-600" : "bg-white text-neutral-800 ring-neutral-300 hover:bg-neutral-50")}>{typed(n)}</button>
          ))}
        </div>
      )}
      <span role="status" className="sr-only">{shown > 0 ? `${formatQty(shown, product.unit)} no carrinho` : ""}</span>
      <Toast notice={notice} onClose={() => setNotice(null)} />
    </>
  );
}
