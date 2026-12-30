"use client";

import { useState, useTransition } from "react";
import { MessageCircle } from "lucide-react";
import { Alert, Button, buttonClass, Field, Input, inputClass } from "@/components/ui";
import { buzz } from "@/components/ui/buzz";
import { Sheet } from "@/components/ui/sheet";
import { useSay } from "@/components/ui/toast-host";
import type { ActionState } from "@/lib/actions/result";
import { parseMoney } from "@/lib/crm/leads";
import { OFFER_DAYS, offerText } from "@/lib/offers";
import { parseQty, unitLabel } from "@/lib/products";
import { moneyText } from "@/lib/proposals";
import { cn, formatBRL } from "@/lib/utils/format";
import { Margin } from "../../produtos/product-form";
import { answerOfferAction, refuseOfferAction } from "./actions";

export type AnswerOffer = {
  id: string; answered: boolean; customer: string; product: string; unit: string; list: number; quantity: number; price: number;
  answerQuantity: number | null; answerPrice: number | null; answerNote: string | null; cost: number | null; supplierMin: number | null; available: number | null;
};

/** Responder: os mesmos números aceitam; números diferentes viram contraproposta. */
export function OfferAnswer({ offer: o, whatsapp }: { offer: AnswerOffer; /** link com a mensagem pronta, depois de respondida */ whatsapp: string | null }) {
  const [panel, setPanel] = useState<"answer" | "refuse" | null>(null);
  const [amount, setAmount] = useState("");
  const [value, setValue] = useState("");
  const [days, setDays] = useState<number>(2);
  const [note, setNote] = useState("");
  const [state, setState] = useState<ActionState>({});
  const say = useSay();
  const [pending, start] = useTransition();
  const err = state.fields ?? {}, from = o.answered ? "answered" as const : "open" as const;
  const n = parseQty(amount), each = parseMoney(value);
  const same = n === o.quantity && each === o.price;
  function show(p: "answer" | "refuse") {
    setAmount(String(o.answerQuantity ?? o.quantity).replace(".", ",")); setValue(moneyText(o.answerPrice ?? o.price)); setNote((p === "answer" && o.answerNote) || ""); setState({}); setPanel(p);
  }
  const run = (call: () => Promise<ActionState>) => start(async () => {
    const r = await call().catch((): ActionState => ({ error: "Sem conexão. Tente de novo." }));
    start(() => {
      if (!r.ok) return (buzz("error"), setState(r));
      buzz("done"); setPanel(null); say(r.message!);
    });
  });
  return (
    <>
      <div className="mt-4 flex flex-wrap gap-2">
        {whatsapp && <a href={whatsapp} target="_blank" rel="noopener noreferrer" className={buttonClass("primary", "md", "grow")}><MessageCircle aria-hidden className="h-4 w-4" />Avisar no WhatsApp</a>}
        <Button type="button" variant={o.answered ? "outline" : "primary"} className="grow" onClick={() => show("answer")}>{o.answered ? "Mudar resposta" : "Responder"}</Button>
        <Button type="button" variant="ghost" onClick={() => show("refuse")}>Recusar</Button>
      </div>
      {panel === "answer" && (
        <Sheet title="Responder oferta" subtitle={`${o.customer} · ${o.product}`} onClose={() => !pending && setPanel(null)}>
          <form noValidate className="space-y-4" onSubmit={(e) => { e.preventDefault(); run(() => answerOfferAction({ id: o.id, from, quantity: amount, price: value, days, note })); }}>
            {state.error && <Alert tone="error">{state.error}</Alert>}
            <dl className="grid grid-cols-2 gap-3 rounded-2xl bg-neutral-50 p-4 text-sm">
              <div className="col-span-2"><dt className="text-neutral-600">O lojista ofereceu</dt><dd className="font-semibold text-navy-950">{offerText(o.quantity, o.unit, o.price)}</dd></div>
              <div><dt className="text-neutral-600">Preço dele na loja</dt><dd className="font-medium tabular-nums text-navy-950">{formatBRL(o.list)}</dd></div>
              {o.cost !== null && <div><dt className="text-neutral-600">Fornecedor pede</dt><dd className="font-medium tabular-nums text-navy-950">{formatBRL(o.cost)}{o.supplierMin !== null && o.supplierMin < o.cost && <span className="block font-normal text-neutral-600">aceita até {formatBRL(o.supplierMin)}</span>}</dd></div>}
            </dl>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Quantidade" htmlFor="an-qty" error={err.quantity}><Input id="an-qty" inputMode="decimal" autoComplete="off" value={amount} onChange={(e) => { setState({}); setAmount(e.target.value); }} aria-invalid={Boolean(err.quantity)} /></Field>
              <Field label={`Preço por ${unitLabel(o.unit)} (R$)`} htmlFor="an-price" error={err.price}><Input id="an-price" inputMode="decimal" autoComplete="off" value={value} onChange={(e) => { setState({}); setValue(e.target.value); }} aria-invalid={Boolean(err.price)} /></Field>
            </div>
            {o.cost !== null && <Margin price={each} cost={o.cost} />}
            <fieldset>
              <legend className="text-sm font-medium text-neutral-700">O lojista tem quanto tempo para fechar?</legend>
              <div className="mt-2 grid grid-cols-4 gap-2">
                {OFFER_DAYS.map((d) => <button key={d} type="button" aria-pressed={days === d} onClick={() => setDays(d)} className={cn("min-h-11 rounded-xl text-sm font-medium ring-1 ring-inset transition active:scale-95", days === d ? "bg-navy-950 text-white ring-navy-950" : "bg-white text-neutral-800 ring-neutral-300")}>{d} {d === 1 ? "dia" : "dias"}</button>)}
              </div>
              {err.days && <p className="mt-1 text-xs font-medium text-red-600">{err.days}</p>}
            </fieldset>
            <Field label="Recado para o lojista (opcional)" htmlFor="an-note" error={err.note}><textarea id="an-note" rows={2} maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} className={inputClass} /></Field>
            <Button size="lg" className="w-full" disabled={pending}>{pending ? "Salvando…" : same ? "Aceitar oferta" : "Enviar contraproposta"}</Button>
            <p className="text-xs leading-relaxed text-neutral-600">{same ? "Para propor outro valor, mude a quantidade ou o preço." : "Diferente do que ele pediu: ele decide se aceita."} O pedido só nasce quando o lojista confirmar.</p>
          </form>
        </Sheet>
      )}
      {panel === "refuse" && (
        <Sheet title="Recusar a oferta?" subtitle={`${o.customer} · ${o.product}`} onClose={() => !pending && setPanel(null)}>
          <form noValidate className="space-y-4" onSubmit={(e) => { e.preventDefault(); run(() => refuseOfferAction({ id: o.id, from, note })); }}>
            {state.error && <Alert tone="error">{state.error}</Alert>}
            <p className="text-sm text-neutral-700">Se der para vender por outro valor, prefira responder com uma contraproposta.</p>
            <Field label="Recado para o lojista (opcional)" htmlFor="an-why" error={err.note} hint="Ele vai ler exatamente este texto."><textarea id="an-why" rows={2} maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} className={inputClass} /></Field>
            <Button size="lg" variant="danger" className="w-full" disabled={pending}>{pending ? "Salvando…" : "Recusar oferta"}</Button>
          </form>
        </Sheet>
      )}
    </>
  );
}
