"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { ArrowRight, HandCoins } from "lucide-react";
import { Alert, Badge, Button, Field, Input, inputClass } from "@/components/ui";
import { buzz } from "@/components/ui/buzz";
import { Sheet } from "@/components/ui/sheet";
import { Toast, type Notice } from "@/components/ui/toast";
import type { ActionState } from "@/lib/actions/result";
import { parseMoney } from "@/lib/crm/leads";
import { belowStore, OFFERS, offerText, type OfferSituation } from "@/lib/offers";
import { parseQty, unitLabel } from "@/lib/products";
import { firstQty, type Buyable } from "@/lib/store";
import { formatBRL } from "@/lib/utils/format";
import { makeOfferAction } from "../offer-actions";

export type LiveOffer = { situation: OfferSituation; quantity: number; price: number };

/** O lojista propõe outro preço. Com uma oferta em andamento, mostra em que pé ela está. */
export function OfferBox({ product: p, price, quantity, live, startOpen }: { product: Buyable; price: number; quantity: number; live: LiveOffer | null; startOpen: boolean }) {
  const waiting = live?.situation === "open";
  const [open, setOpen] = useState(startOpen && !waiting);
  const [amount, setAmount] = useState(String(quantity > 0 ? quantity : firstQty(p)).replace(".", ","));
  const [value, setValue] = useState("");
  const [note, setNote] = useState("");
  const [state, setState] = useState<ActionState>({});
  const [notice, setNotice] = useState<Notice | null>(null);
  const [pending, start] = useTransition();
  const err = state.fields ?? {};
  const n = parseQty(amount), each = parseMoney(value);
  const total = n && each && n > 0 && each > 0 ? n * each : null;
  const send = () => start(async () => {
    const r = await makeOfferAction({ product: p.id, quantity: amount, price: value, note }).catch((): ActionState => ({ error: "Sem conexão. Veja em Pedidos se a oferta foi enviada antes de tentar de novo." }));
    start(() => {
      if (!r.ok) return (buzz("error"), setState(r));
      buzz("done"); setOpen(false); setState({}); setValue(""); setNote(""); setNotice({ key: Date.now(), text: r.message! });
    });
  });
  return (
    <>
      {live ? (
        <Link href="/conta/ofertas" className="animate-enter group flex items-center gap-3 rounded-2xl bg-neutral-50 p-3.5 text-sm ring-1 ring-inset ring-neutral-200 transition active:scale-[0.99]">
          <span className="min-w-0 flex-1"><Badge tone={OFFERS[live.situation].tone}>{OFFERS[live.situation].mine}</Badge><span className="mt-1.5 block text-neutral-700">{waiting ? "Sua oferta" : "Combinado"}: {offerText(live.quantity, p.unit, live.price)}</span></span>
          <span className="flex shrink-0 items-center gap-1 font-semibold text-accent-700">{waiting ? "Ver" : "Fechar"}<ArrowRight aria-hidden className="h-4 w-4 transition group-hover:translate-x-0.5" /></span>
        </Link>
      ) : <Button type="button" variant="outline" size="lg" className="w-full" onClick={() => { setState({}); setOpen(true); }}><HandCoins aria-hidden className="h-5 w-5" />Fazer uma oferta</Button>}
      {open && (
        <Sheet title="Fazer uma oferta" subtitle={p.name} onClose={() => !pending && setOpen(false)}>
          <form noValidate className="space-y-4" onSubmit={(e) => { e.preventDefault(); send(); }}>
            {state.error && <Alert tone="error">{state.error}</Alert>}
            <p className="text-sm text-neutral-700">Na loja: <span className="font-semibold tabular-nums text-navy-950">{formatBRL(price)}</span> por {unitLabel(p.unit)}.</p>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Quantas quer" htmlFor="of-qty" error={err.quantity}><Input id="of-qty" inputMode="decimal" autoComplete="off" maxLength={10} value={amount} onChange={(e) => { setState({}); setAmount(e.target.value); }} aria-invalid={Boolean(err.quantity)} /></Field>
              <Field label="Quanto paga em cada" htmlFor="of-price" error={err.price}>
                <span className="relative block"><span aria-hidden className="absolute inset-y-0 left-3.5 grid place-items-center text-neutral-600">R$</span><Input id="of-price" inputMode="decimal" autoComplete="off" maxLength={12} value={value} onChange={(e) => { setState({}); setValue(e.target.value); }} aria-invalid={Boolean(err.price)} className="pl-11" /></span>
              </Field>
            </div>
            <div aria-live="polite" className="empty:hidden">
              {total !== null && <p className="animate-enter flex items-end justify-between gap-3 rounded-2xl bg-accent-50 p-4 text-sm text-neutral-700"><span>Total da oferta<span className="block text-2xl font-semibold tabular-nums text-navy-950">{formatBRL(total)}</span></span><span className="text-right">{belowStore(price, each!)}</span></p>}
            </div>
            <Field label="Recado (opcional)" htmlFor="of-note" error={err.note}><textarea id="of-note" rows={2} maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Forma de pagamento, prazo…" className={inputClass} /></Field>
            <Button size="lg" className="w-full" disabled={pending}>{pending ? "Enviando…" : "Enviar oferta"}</Button>
            <p className="text-xs leading-relaxed text-neutral-600">Ainda não é um pedido e nada é cobrado. A LIBARA pode aceitar, recusar ou responder com outro valor. A mercadoria só fica separada quando você fechar o pedido.</p>
          </form>
        </Sheet>
      )}
      <Toast notice={notice} onClose={() => setNotice(null)} />
    </>
  );
}
