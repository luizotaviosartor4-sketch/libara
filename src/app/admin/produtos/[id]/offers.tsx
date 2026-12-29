"use client";

import { useState, useTransition } from "react";
import { BadgePercent, Plus, X } from "lucide-react";
import { Alert, Badge, Button, Card, Field, Input } from "@/components/ui";
import { Sheet } from "@/components/ui/sheet";
import { Toast, type Notice } from "@/components/ui/toast";
import type { ActionState } from "@/lib/actions/result";
import { formatPercent, formatQty, parseQty, unitLabel } from "@/lib/products";
import { offerPrice } from "@/lib/store";
import { formatBRL } from "@/lib/utils/format";
import { saveOffersAction } from "../actions";

export type Offers = { offer: { percent: number; until: string | null; ended: boolean } | null; breaks: { quantity: number; percent: number }[] };
type Row = { key: number; quantity: string; percent: string };
const text = (n: number) => String(n).replace(".", ",");
const day = (d: string) => d.split("-").reverse().join("/");

/** Oferta e "leve mais, pague menos" do produto, com o preço que cada desconto dá. */
export function OffersCard({ productId, unit, price, cost, cap, today, value, canWrite }: {
  productId: string; unit: string; price: number; /** nulo quando não informado ou a pessoa não pode ver */ cost: number | null; cap: number; today: string; value: Offers; canWrite: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [notice, setNotice] = useState<Notice | null>(null);
  const { offer, breaks } = value;
  const now = offer && !offer.ended ? offer.percent : 0;
  return (
    <Card className="p-5">
      <div className="flex items-center justify-between gap-3">
        <h2 className="font-semibold text-navy-950">Ofertas</h2>
        {canWrite && <Button size="sm" variant="outline" onClick={() => setOpen(true)}>{offer || breaks.length ? "Alterar" : <><Plus aria-hidden className="h-4 w-4" />Criar oferta</>}</Button>}
      </div>
      {offer || breaks.length ? (
        <ul className="mt-3 space-y-2.5 text-sm">
          {offer && <li className="flex items-start justify-between gap-3"><span className="text-neutral-700">Oferta de {formatPercent(offer.percent)} <Badge tone={offer.ended ? "neutral" : "green"}>{offer.ended ? `Acabou em ${day(offer.until!)}` : offer.until ? `Até ${day(offer.until)}` : "Sem data para acabar"}</Badge></span><span className="shrink-0 font-semibold tabular-nums text-navy-950">{formatBRL(offerPrice(price, offer.percent, 0, cap))}</span></li>}
          {breaks.map((b) => <li key={b.quantity} className="flex items-start justify-between gap-3"><span className="text-neutral-700">A partir de {formatQty(b.quantity, unit)}: {formatPercent(b.percent)} de desconto</span><span className="shrink-0 font-semibold tabular-nums text-navy-950">{formatBRL(offerPrice(price, now, b.percent, cap))}</span></li>)}
        </ul>
      ) : <p className="mt-2 flex items-center gap-3 text-sm text-neutral-600"><BadgePercent aria-hidden className="h-5 w-5 shrink-0 text-neutral-400" />Sem desconto. Todos pagam o preço de tabela, menos o desconto do nível de cada um.</p>}
      {open && <OfferSheet {...{ productId, unit, price, cost, cap, today, value }} onClose={() => setOpen(false)} onSaved={(t) => { setOpen(false); setNotice({ key: Date.now(), text: t }); }} />}
      <Toast notice={notice} onClose={() => setNotice(null)} />
    </Card>
  );
}

function OfferSheet({ productId, unit, price, cost, cap, today, value, onClose, onSaved }: {
  productId: string; unit: string; price: number; cost: number | null; cap: number; today: string; value: Offers; onClose: () => void; onSaved: (text: string) => void;
}) {
  const [percent, setPercent] = useState(value.offer ? text(value.offer.percent) : "");
  const [until, setUntil] = useState(value.offer?.until ?? "");
  const [rows, setRows] = useState<Row[]>(value.breaks.map((b, i) => ({ key: i, quantity: text(b.quantity), percent: text(b.percent) })));
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  const read = (t: string) => { const n = parseQty(t.replace("%", "")); return n !== null && n > 0 && n <= cap ? n : null; };
  const off = read(percent) ?? 0;
  const result = (extra: number) => {
    const p = offerPrice(price, off, extra, cap);
    const low = cost !== null && p <= cost;
    return <span className={low ? "font-medium text-red-700" : "text-neutral-600"}>{low ? `${formatBRL(p)}: não cobre o custo de ${formatBRL(cost)}` : `Fica por ${formatBRL(p)}`}</span>;
  };
  const set = (key: number, change: Partial<Row>) => setRows(rows.map((r) => (r.key === key ? { ...r, ...change } : r)));
  function save(event: React.FormEvent) {
    event.preventDefault();
    const num = (t: string) => parseQty(t.replace("%", "")) ?? NaN;
    const input = { offer: percent.trim() ? { percent: num(percent), until: until || null } : null, breaks: rows.filter((r) => r.quantity.trim() || r.percent.trim()).map((r) => ({ quantity: num(r.quantity), percent: num(r.percent) })) };
    if (!input.offer && until) return setError("Informe o desconto da oferta, ou apague a data.");
    setError("");
    start(async () => {
      const r = await saveOffersAction(productId, input).catch((): ActionState => ({ error: "Sem conexão. Tente de novo." }));
      start(() => { if (r.error) setError(r.error); else onSaved(r.message!); });
    });
  }
  return (
    <Sheet title="Ofertas do produto" subtitle={`Preço de tabela: ${formatBRL(price)} por ${unitLabel(unit)}`} onClose={onClose}>
      <form onSubmit={save} className="space-y-6">
        <div>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Desconto (%)" htmlFor="oferta"><Input id="oferta" inputMode="decimal" autoComplete="off" maxLength={6} placeholder="Ex.: 15" value={percent} onChange={(e) => setPercent(e.target.value)} /></Field>
            <Field label="Até quando (opcional)" htmlFor="oferta-ate"><Input id="oferta-ate" type="date" min={today} value={until} onChange={(e) => setUntil(e.target.value)} /></Field>
          </div>
          <p className="mt-2 text-sm">{off > 0 ? result(0) : <span className="text-neutral-600">Deixe em branco para não ter oferta.</span>}</p>
        </div>
        <fieldset>
          <legend className="font-semibold text-navy-950">Leve mais, pague menos</legend>
          <ul className="mt-2 space-y-3">
            {rows.map((r, i) => (
              <li key={r.key} className="animate-enter">
                <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_2.75rem] items-end gap-2">
                  <Field label={`A partir de (${unitLabel(unit, 2)})`} htmlFor={`faixa-q-${i}`}><Input id={`faixa-q-${i}`} inputMode="decimal" autoComplete="off" maxLength={10} value={r.quantity} onChange={(e) => set(r.key, { quantity: e.target.value })} /></Field>
                  <Field label="Desconto (%)" htmlFor={`faixa-p-${i}`}><Input id={`faixa-p-${i}`} inputMode="decimal" autoComplete="off" maxLength={6} value={r.percent} onChange={(e) => set(r.key, { percent: e.target.value })} /></Field>
                  <button type="button" aria-label={`Tirar faixa ${i + 1}`} onClick={() => setRows(rows.filter((x) => x.key !== r.key))} className="grid h-12 w-11 place-items-center rounded-xl text-neutral-600 transition hover:bg-neutral-100 active:scale-90"><X aria-hidden className="h-5 w-5" /></button>
                </div>
                {(read(r.percent) ?? 0) > 0 && <p className="mt-1.5 text-sm">{result(read(r.percent)!)}</p>}
              </li>
            ))}
          </ul>
          {rows.length < 4 && <Button type="button" variant="outline" className="mt-3 w-full" onClick={() => setRows([...rows, { key: Math.max(-1, ...rows.map((r) => r.key)) + 1, quantity: "", percent: "" }])}><Plus aria-hidden className="h-4 w-4" />Adicionar faixa</Button>}
        </fieldset>
        {error && <Alert tone="error">{error}</Alert>}
        <Button type="submit" size="lg" className="w-full" disabled={pending}>{pending ? "Salvando…" : "Salvar ofertas"}</Button>
        <p className="text-xs leading-relaxed text-neutral-600">Vale na loja e nas propostas novas. O desconto do nível do lojista entra junto, até o limite de {formatPercent(cap)} no total.</p>
      </form>
    </Sheet>
  );
}
