"use client";

import Link from "next/link";
import { useEffect, useRef, useState, useTransition } from "react";
import { ArrowDown, MapPin, Plus, Send, Store, X } from "lucide-react";
import { ProductPhoto } from "@/app/admin/produtos/parts";
import { AddressSheet } from "@/components/store/address-sheet";
import { ABOVE_TABS } from "@/components/store/cart-bar";
import { CartControl } from "@/components/store/cart-control";
import { useCartSaving } from "@/components/store/store-shell";
import { Alert, Button, Card, Field, inputClass } from "@/components/ui";
import { buzz } from "@/components/ui/buzz";
import { Toast, type Notice } from "@/components/ui/toast";
import { prefersCalm } from "@/components/ui/use-slide";
import type { ActionState } from "@/lib/actions/result";
import { unitLabel } from "@/lib/products";
import type { Cart } from "@/lib/store";
import { cn, formatBRL } from "@/lib/utils/format";
import { placeOrderAction, setCartAction } from "../actions";

type Place = { id: string; label: string; lines: string[] };
const PICKUP = "retirar";

export function CartView({ cart, addresses, recipient }: { cart: Cart; addresses: Place[]; recipient: string }) {
  const [where, setWhere] = useState(addresses[0]?.id ?? "");
  const [notes, setNotes] = useState("");
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  const { saving, track } = useCartSaving();
  const [leaving, setLeaving] = useState<string | null>(null);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [, startRemove] = useTransition();
  // A barra de baixo leva até a entrega e o resumo; some quando eles já estão na tela.
  const place = useRef<HTMLDivElement>(null);
  const [below, setBelow] = useState(false);
  useEffect(() => {
    const seen = new IntersectionObserver(([e]) => setBelow(!e!.isIntersecting && e!.boundingClientRect.top > 0), { rootMargin: "0px 0px -160px 0px" });
    seen.observe(place.current!);
    return () => seen.disconnect();
  }, []);
  function remove(id: string) {
    setLeaving(id);
    track(1);
    startRemove(async () => {
      const r = await setCartAction(id, 0).catch((): ActionState => ({ error: "Sem conexão. Nada foi alterado." }));
      startRemove(() => { track(-1); setLeaving(null); if (r.error) setNotice({ key: Date.now(), text: r.error, error: true }); });
    });
  }
  const problems = cart.items.filter((i) => i.problem).length;
  const short = cart.min_order > 0 ? Math.max(0, cart.min_order - cart.total) : 0;
  const discount = Math.round((cart.subtotal - cart.total) * 100) / 100;

  function send() {
    if (!where) return (buzz("error"), setError("Escolha onde receber, ou marque que vai retirar."));
    setError("");
    start(async () => {
      const r = await placeOrderAction({ total: cart.total, pickup: where === PICKUP, address: where === PICKUP ? null : where, notes }).catch((e): ActionState => {
        if (String((e as { digest?: string })?.digest).startsWith("NEXT_REDIRECT")) throw e;
        return { error: "Sem conexão. Veja em Meus pedidos se ele foi enviado antes de tentar de novo." };
      });
      start(() => { if (r?.error) { buzz("error"); setError(r.error); } });
    });
  }
  const option = (id: string, icon: React.ReactNode, title: string, lines: string[]) => (
    <label key={id} className={cn("flex cursor-pointer items-start gap-3 rounded-2xl p-3.5 text-sm ring-1 ring-inset transition duration-200 active:scale-[0.99]", where === id ? "bg-accent-50 ring-2 ring-accent-600" : "bg-white ring-neutral-200 hover:bg-neutral-50")}>
      <input type="radio" name="entrega" value={id} checked={where === id} onChange={() => { setWhere(id); setError(""); }} className="sr-only" />
      <span aria-hidden className={cn("grid h-9 w-9 shrink-0 place-items-center rounded-xl transition", where === id ? "bg-navy-950 text-accent-500" : "bg-neutral-100 text-neutral-700")}>{icon}</span>
      <span className="min-w-0 break-words"><span className="block font-medium text-navy-950">{title}</span>{lines.map((l) => <span key={l} className="block text-neutral-600">{l}</span>)}</span>
    </label>
  );
  const row = "flex justify-between gap-3";

  return (
    <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_22rem]">
      <div className="min-w-0 space-y-5">
        <Card className="px-4 sm:px-5">
          <ul className="divide-y divide-neutral-100">
            {cart.items.map((i) => (
              <li key={i.id} className={cn("animate-enter relative flex gap-3.5 py-4 transition duration-200", leaving === i.id && "translate-x-6 opacity-30")}>
                <button type="button" aria-label={`Remover ${i.name}`} disabled={leaving !== null} onClick={() => remove(i.id)} className="absolute -right-2 top-2 z-[1] grid h-11 w-11 place-items-center rounded-xl text-neutral-500 transition hover:bg-neutral-100 hover:text-red-700 active:scale-90"><X aria-hidden className="h-[1.125rem] w-[1.125rem]" /></button>
                <Link href={`/loja/${i.slug}`} aria-hidden tabIndex={-1} className="group shrink-0"><ProductPhoto path={i.cover} alt="" className="w-16 rounded-2xl sm:w-20" /></Link>
                <div className="min-w-0 flex-1">
                  <Link href={`/loja/${i.slug}`} className="hit block break-words pr-9 text-sm font-semibold leading-snug text-navy-950 hover:underline">{i.name}</Link>
                  {i.unit_price !== null && <p className="mt-0.5 text-sm tabular-nums text-neutral-600">{(i.list_price ?? 0) > i.unit_price && <><s className="text-neutral-500">{formatBRL(i.list_price)}</s> </>}{formatBRL(i.unit_price)} / {unitLabel(i.unit)}</p>}
                  {i.problem && <p role="alert" className="mt-1 text-sm font-medium text-red-700">{i.problem}</p>}
                  <div className="mt-2.5 flex flex-wrap items-center justify-between gap-x-3 gap-y-2"><div className="w-36 sm:w-44"><CartControl product={{ id: i.id, name: i.name, unit: i.unit, fraction: i.allow_fraction, min: i.min_order_qty, multiple: i.order_multiple }} quantity={i.quantity} /></div>{i.line_total !== null && <span className="ml-auto font-semibold tabular-nums text-navy-950">{formatBRL(i.line_total)}</span>}</div>
                </div>
              </li>
            ))}
          </ul>
        </Card>
        <Card ref={place} className="scroll-mt-20 space-y-3 p-4 sm:p-5">
          <h2 className="font-semibold text-navy-950">Onde receber</h2>
          <div role="radiogroup" aria-label="Onde receber" className="space-y-2.5">
            {addresses.map((a) => option(a.id, <MapPin className="h-[1.125rem] w-[1.125rem]" />, a.lines[0] ?? a.label, a.lines.slice(1)))}
            {option(PICKUP, <Store className="h-[1.125rem] w-[1.125rem]" />, "Vou retirar na LIBARA", ["A equipe combina o dia com você"])}
          </div>
          <Button type="button" variant="outline" className="w-full" onClick={() => setAdding(true)}><Plus aria-hidden className="h-4 w-4" />Outro endereço</Button>
        </Card>
      </div>

      <Card className="space-y-4 p-5 lg:sticky lg:top-24">
        <h2 className="font-semibold text-navy-950">Resumo</h2>
        <dl className={cn("space-y-2 text-sm transition", saving && "opacity-50")}>
          <div className={row}><dt className="text-neutral-600">Produtos</dt><dd className="tabular-nums text-neutral-900">{formatBRL(cart.subtotal)}</dd></div>
          {discount > 0 && <div className={row}><dt className="text-neutral-600">Seu desconto</dt><dd className="font-medium tabular-nums text-accent-700">−{formatBRL(discount)}</dd></div>}
          <div className={row}><dt className="text-neutral-600">Frete</dt><dd className="text-neutral-900">{where === PICKUP ? "Sem frete" : "A combinar"}</dd></div>
          <div className={cn(row, "items-end border-t border-neutral-100 pt-3")}><dt className="font-medium text-navy-950">Total</dt><dd className="text-2xl font-semibold tabular-nums text-navy-950">{formatBRL(cart.total)}</dd></div>
        </dl>
        {short > 0 && (
          <div className="rounded-xl bg-amber-50 p-3 text-sm text-amber-900">
            <p>Faltam <span className="font-semibold tabular-nums">{formatBRL(short)}</span> para o pedido mínimo de {formatBRL(cart.min_order)}.</p>
            <span aria-hidden className="mt-2 block h-1.5 overflow-hidden rounded-full bg-amber-200/70"><span className="block h-full rounded-full bg-amber-600 transition-[width] duration-500" style={{ width: `${(cart.total / cart.min_order) * 100}%` }} /></span>
          </div>
        )}
        <Field label="Recado para a LIBARA (opcional)" htmlFor="recado"><textarea id="recado" rows={2} maxLength={500} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Horário de entrega, forma de pagamento…" className={inputClass} /></Field>
        {error && <Alert tone="error">{error}</Alert>}
        <Button type="button" size="lg" className="w-full" disabled={pending || saving || problems > 0 || short > 0} onClick={send}><Send aria-hidden className="h-[1.125rem] w-[1.125rem]" />{pending ? "Enviando…" : "Enviar pedido"}</Button>
        <p className="text-xs leading-relaxed text-neutral-600">{problems > 0 ? "Acerte os produtos marcados em vermelho para enviar." : "Nada é cobrado agora. A LIBARA confirma o frete e o pagamento com você."}</p>
      </Card>
      {below && (
        <div className={ABOVE_TABS}>
          <button type="button" onClick={() => place.current?.scrollIntoView({ behavior: prefersCalm() ? "instant" : "smooth" })} className="animate-enter flex min-h-14 w-full items-center gap-3 rounded-2xl bg-accent-500 px-4 py-2 text-left text-navy-950 shadow-[0_14px_30px_-10px_rgb(0_0_0/0.45)] transition active:scale-[0.98]">
            <span className="min-w-0 flex-1"><span className={cn("block text-base font-semibold leading-tight tabular-nums transition", saving && "opacity-50")}>{formatBRL(cart.total)}</span><span className="block truncate text-xs">{short > 0 ? `Faltam ${formatBRL(short)} para o mínimo` : "Total dos produtos"}</span></span>
            <span className="flex shrink-0 items-center gap-1.5 text-sm font-semibold">Continuar<ArrowDown aria-hidden className="h-4 w-4" /></span>
          </button>
        </div>
      )}
      <Toast notice={notice} onClose={() => setNotice(null)} />
      {adding && <AddressSheet recipient={recipient} onClose={() => setAdding(false)} onSaved={(id) => { setAdding(false); setWhere(id); setError(""); }} />}
    </div>
  );
}
