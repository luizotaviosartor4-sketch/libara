"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { PICKUP, PlacePicker, type Place } from "@/components/store/place-picker";
import { ResaleConsent } from "@/components/store/resale";
import { Alert, Button, buttonClass, Field, inputClass } from "@/components/ui";
import { buzz } from "@/components/ui/buzz";
import { Sheet } from "@/components/ui/sheet";
import { useSay } from "@/components/ui/toast-host";
import type { ActionState } from "@/lib/actions/result";
import { formatBRL } from "@/lib/utils/format";
import { closeOfferAction, withdrawOfferAction } from "../../loja/offer-actions";

/** Fechar o pedido, fazer outra oferta ou desistir. */
export function OfferControls({ id, name, text, quantity, price, answered, again, canClose, rule, addresses, recipient }: {
  id: string; name: string; text: string; quantity: number; price: number; answered: boolean; /** página do produto, se ele ainda está à venda */ again: string | null; canClose: boolean; /** regra de revenda do fornecedor */ rule: string | null; addresses: Place[]; recipient: string;
}) {
  const [panel, setPanel] = useState<"close" | "withdraw" | null>(null);
  const [where, setWhere] = useState(addresses[0]?.id ?? "");
  const [notes, setNotes] = useState("");
  const [agreed, setAgreed] = useState("");
  const [missing, setMissing] = useState(false);
  const [error, setError] = useState("");
  const say = useSay();
  const [pending, start] = useTransition();
  const show = (p: typeof panel) => { setError(""); setPanel(p); };
  function close() {
    if (!where) return (buzz("error"), setError("Escolha onde receber, ou marque que vai retirar."));
    if (rule && agreed !== rule) return (buzz("error"), setMissing(true), setError("Leia a regra de revenda e marque que vai cumprir."));
    setError("");
    start(async () => {
      const r = await closeOfferAction({ id, quantity, price, pickup: where === PICKUP, address: where === PICKUP ? null : where, notes, rules: rule ? [rule] : [] }).catch((e): ActionState => {
        if (String((e as { digest?: string })?.digest).startsWith("NEXT_REDIRECT")) throw e;
        return { error: "Sem conexão. Veja em Meus pedidos se ele foi enviado antes de tentar de novo." };
      });
      start(() => { if (r?.error) { buzz("error"); setError(r.error); } });
    });
  }
  const withdraw = () => start(async () => {
    const r = await withdrawOfferAction(id).catch((): ActionState => ({ error: "Sem conexão. Tente de novo." }));
    start(() => { setPanel(null); say(r.error ?? r.message!, Boolean(r.error)); });
  });
  return (
    <>
      <div className="mt-4 flex flex-wrap gap-2">
        {answered && canClose && <Button type="button" size="lg" className="w-full" onClick={() => show("close")}>Fechar pedido</Button>}
        {answered && again && <Link href={again} className={buttonClass("outline", "md", "grow")}>Fazer outra oferta</Link>}
        <Button type="button" variant="ghost" className="grow" onClick={() => show("withdraw")}>{answered ? "Não quero" : "Cancelar oferta"}</Button>
      </div>
      {panel === "close" && (
        <Sheet title="Fechar pedido" subtitle={name} onClose={() => !pending && setPanel(null)}>
          <div className="space-y-4">
            <p className="flex items-end justify-between gap-3 rounded-2xl bg-accent-50 p-4 text-sm text-neutral-700"><span>{text}<span className="block text-2xl font-semibold tabular-nums text-navy-950">{formatBRL(quantity * price)}</span></span><span className="shrink-0">+ frete a combinar</span></p>
            <h3 className="font-semibold text-navy-950">Onde receber</h3>
            <PlacePicker addresses={addresses} recipient={recipient} value={where} onChange={(v) => { setWhere(v); setError(""); }} />
            <Field label="Recado para a LIBARA (opcional)" htmlFor="of-notes"><textarea id="of-notes" rows={2} maxLength={500} value={notes} onChange={(e) => setNotes(e.target.value)} className={inputClass} /></Field>
            <ResaleConsent rules={rule ? [rule] : []} checked={agreed === rule} missing={missing} onChange={(on) => { setAgreed(on ? rule! : ""); setMissing(false); setError(""); }} />
            {error && <Alert tone="error">{error}</Alert>}
            <Button type="button" size="lg" className="w-full" disabled={pending} onClick={close}>{pending ? "Enviando…" : "Confirmar pedido"}</Button>
            <p className="text-xs leading-relaxed text-neutral-600">Nada é cobrado agora. A LIBARA confirma o frete e o pagamento com você.</p>
          </div>
        </Sheet>
      )}
      {panel === "withdraw" && (
        <Sheet title={answered ? "Dispensar esta resposta?" : "Cancelar a oferta?"} subtitle={name} onClose={() => setPanel(null)}>
          <p className="text-sm text-neutral-700">{answered ? "O valor combinado deixa de valer. Se mudar de ideia, faça uma nova oferta." : "A LIBARA deixa de analisar. Você pode fazer outra depois."}</p>
          <Button type="button" size="lg" variant="danger" className="mt-5 w-full" disabled={pending} onClick={withdraw}>{pending ? "Salvando…" : answered ? "Dispensar" : "Cancelar oferta"}</Button>
        </Sheet>
      )}
    </>
  );
}
