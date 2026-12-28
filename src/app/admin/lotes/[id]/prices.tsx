"use client";

import { useState, useTransition } from "react";
import { ExternalLink, Trash2 } from "lucide-react";
import { Alert, Badge, Button, Card, Field, Input, inputClass, Select } from "@/components/ui";
import { Sheet } from "@/components/ui/sheet";
import { Toast, type Notice } from "@/components/ui/toast";
import type { ActionState } from "@/lib/actions/result";
import { CONDITIONS, dateOnly, type Condition } from "@/lib/lots";
import { AUDIENCES, excluded, MIN_SOURCES, unitPrice, type Audience, type Reference } from "@/lib/match/prices";
import { formatBRL } from "@/lib/utils/format";
import type { SavedPrice } from "../insights";
import { addPriceAction, removePriceAction } from "../match-actions";

export function MarketPrices({ lotId, condition, asking, prices, refs, today, me, canRemoveAll, canAdd }: {
  lotId: string; condition: Condition | null; asking: number | null; prices: SavedPrice[]; refs: Record<Audience, Reference | null>; today: string; me: string; canRemoveAll: boolean; canAdd: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [asked, setAsked] = useState("");
  const [state, setState] = useState<ActionState>({});
  const [notice, setNotice] = useState<Notice | null>(null);
  const [pending, start] = useTransition();
  const err = state.fields ?? {};

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    start(async () => {
      const r = await addPriceAction(data).catch((): ActionState => ({ error: "Sem conexão. O preço não foi guardado." }));
      start(() => { if (r.ok) { setOpen(false); setState({}); setNotice({ key: Date.now(), text: r.message! }); } else setState(r); });
    });
  }
  function remove(id: string) {
    start(async () => {
      const r = await removePriceAction(id).catch((): ActionState => ({ error: "Sem conexão. Nada foi apagado." }));
      start(() => { setAsked(""); setNotice({ key: Date.now(), text: r.error ?? r.message!, error: Boolean(r.error) }); });
    });
  }
  return (
    <Card className="p-5">
      <div className="flex items-start justify-between gap-3">
        <h2 className="font-semibold text-navy-950">Preços de mercado</h2>
        {canAdd && <Button size="sm" variant="outline" onClick={() => { setState({}); setOpen(true); }}>Anotar preço</Button>}
      </div>
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        {(["consumer", "reseller"] as const).map((a) => <Range key={a} title={AUDIENCES[a]} r={refs[a]} asking={asking} />)}
      </div>
      {prices.length > 0 && (
        <details className="group mt-3 text-sm" open={prices.length <= 3}>
          <summary className="min-h-10 cursor-pointer py-2 font-medium text-neutral-800">{prices.length === 1 ? "1 preço anotado" : `${prices.length} preços anotados`}</summary>
          <ul className="divide-y divide-neutral-100 border-t border-neutral-100">
            {prices.map((p) => {
              const out = excluded(p, condition, today);
              return (
                <li key={p.id} className="py-3">
                  <div className="flex items-start gap-2">
                    <div className="min-w-0 flex-1">
                      <p className="flex flex-wrap items-baseline gap-x-2"><span className="font-semibold tabular-nums text-navy-950">{formatBRL(unitPrice(p))}</span><span className="text-neutral-600">{p.audience === "consumer" ? "consumidor" : "atacado"}</span></p>
                      <p className="break-words text-neutral-800">{p.url ? <a href={p.url} target="_blank" rel="noopener noreferrer nofollow" className="font-medium text-accent-700 hover:underline">{p.seller} <ExternalLink aria-hidden className="inline h-3.5 w-3.5" /><span className="sr-only">(abre em outra aba)</span></a> : p.seller}</p>
                      <p className="break-words text-xs text-neutral-600">{[`Visto em ${dateOnly(p.observed_on)}`, CONDITIONS[p.condition], p.variant, p.pack_qty !== 1 && `${formatBRL(p.price)} com ${p.pack_qty.toLocaleString("pt-BR")} unidades`, p.freight !== null && (p.freight ? `mais ${formatBRL(p.freight)} de frete` : "frete grátis"), p.note].filter(Boolean).join(" · ")}</p>
                      {out && <p className="mt-1"><Badge tone="amber">Fora da conta: {out}</Badge></p>}
                    </div>
                    {(canRemoveAll || p.created_by === me) && <button type="button" disabled={pending} onClick={() => setAsked(p.id)} aria-label={`Apagar o preço de ${p.seller}`} className="-mr-2 grid h-10 w-10 shrink-0 place-items-center rounded-lg text-neutral-600 hover:bg-neutral-100"><Trash2 aria-hidden className="h-4 w-4" /></button>}
                  </div>
                  {asked === p.id && (
                    <div className="animate-enter mt-2 flex flex-wrap items-center gap-2 text-neutral-700">
                      <span className="mr-auto">Apagar este preço?</span>
                      <Button size="sm" variant="danger" disabled={pending} onClick={() => remove(p.id)}>{pending ? "Apagando…" : "Apagar"}</Button>
                      <Button size="sm" variant="ghost" onClick={() => setAsked("")}>Cancelar</Button>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        </details>
      )}
      <p className="mt-3 text-xs leading-relaxed text-neutral-600">Entram na conta só o mesmo produto, na mesma condição, visto há até 90 dias. Um preço por vendedor, por unidade e sem frete.</p>
      {open && (
        <Sheet title="Anotar preço" subtitle="Um preço que você viu à venda. Nada é buscado sozinho." onClose={() => setOpen(false)}>
          <form onSubmit={submit} noValidate className="space-y-4">
            {state.error && <Alert tone="error">{state.error}</Alert>}
            <input type="hidden" name="lot_id" value={lotId} />
            <div className="grid grid-cols-2 gap-3">
              <Field label="Preço do anúncio (R$)" htmlFor="mp-price" error={err.price}><Input id="mp-price" name="price" inputMode="decimal" placeholder="89,90" aria-invalid={Boolean(err.price)} /></Field>
              <Field label="Unidades no anúncio" htmlFor="mp-pack" error={err.pack_qty}><Input id="mp-pack" name="pack_qty" inputMode="decimal" defaultValue="1" aria-invalid={Boolean(err.pack_qty)} /></Field>
            </div>
            <Field label="Tipo de preço" htmlFor="mp-aud" error={err.audience}><Select id="mp-aud" name="audience" defaultValue="consumer">{Object.entries(AUDIENCES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select></Field>
            <Field label="Onde viu" htmlFor="mp-seller" error={err.seller}><Input id="mp-seller" name="seller" maxLength={120} placeholder="Nome da loja ou do vendedor" aria-invalid={Boolean(err.seller)} /></Field>
            <Field label="Link" htmlFor="mp-url" error={err.url} hint="Sem link? Conte na observação onde viu."><Input id="mp-url" name="url" type="url" inputMode="url" maxLength={1000} placeholder="https://" aria-invalid={Boolean(err.url)} /></Field>
            <Field label="É o mesmo produto?" htmlFor="mp-eq" error={err.equivalent} hint="Mesma marca, modelo, tamanho e voltagem. Parecido fica anotado, mas não entra na conta.">
              <Select id="mp-eq" name="equivalent" defaultValue="" aria-invalid={Boolean(err.equivalent)}><option value="">Escolha</option><option value="yes">Sim, o mesmo</option><option value="no">Não, só parecido</option></Select>
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Condição" htmlFor="mp-cond" error={err.condition}><Select id="mp-cond" name="condition" defaultValue={condition ?? "new"}>{Object.entries(CONDITIONS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select></Field>
              <Field label="Visto em" htmlFor="mp-date" error={err.observed_on}><Input id="mp-date" name="observed_on" type="date" defaultValue={today} max={today} aria-invalid={Boolean(err.observed_on)} /></Field>
              <Field label="Frete (R$)" htmlFor="mp-freight" error={err.freight}><Input id="mp-freight" name="freight" inputMode="decimal" placeholder="Opcional" aria-invalid={Boolean(err.freight)} /></Field>
              <Field label="Variação" htmlFor="mp-var" error={err.variant}><Input id="mp-var" name="variant" maxLength={200} placeholder="Tamanho, cor" /></Field>
            </div>
            <Field label="Observação" htmlFor="mp-note" error={err.note}><textarea id="mp-note" name="note" rows={2} maxLength={500} className={inputClass} /></Field>
            <Button className="w-full" size="lg" disabled={pending}>{pending ? "Guardando…" : "Guardar preço"}</Button>
          </form>
        </Sheet>
      )}
      <Toast notice={notice} onClose={() => setNotice(null)} />
    </Card>
  );
}

function Range({ title, r, asking }: { title: string; r: Reference | null; asking: number | null }) {
  return (
    <div className="rounded-xl bg-neutral-50 p-4 text-sm">
      <p className="text-neutral-600">{title}</p>
      {r?.reliable ? (
        <>
          <p className="mt-1 text-xl font-semibold tabular-nums text-navy-950">{formatBRL(r.median)}</p>
          <p className="text-neutral-800">De {formatBRL(r.min)} a {formatBRL(r.max)}</p>
          <p className="mt-1 text-xs text-neutral-600">Preço do meio entre {r.sources} vendedores. Mais recente: {dateOnly(r.latest)}.{asking !== null && ` O lote pede ${formatBRL(asking)}.`}</p>
        </>
      ) : (
        <>
          <p className="mt-1 font-medium text-neutral-900">Sem referência confiável</p>
          <p className="text-xs leading-relaxed text-neutral-600">{r ? `${r.sources} de ${MIN_SOURCES} vendedores.` : `Nenhum preço que sirva ainda.`} Precisa de {MIN_SOURCES}.</p>
        </>
      )}
    </div>
  );
}
