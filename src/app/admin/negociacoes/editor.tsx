"use client";

import { startTransition, useActionState, useEffect, useRef, useState, useTransition } from "react";
import { Loader2, Plus, Search, Trash2 } from "lucide-react";
import { Alert, Button, ButtonLink, Card, Field, Input, inputClass, Select } from "@/components/ui";
import { Sheet } from "@/components/ui/sheet";
import type { ActionState } from "@/lib/actions/result";
import { parseMoney } from "@/lib/crm/leads";
import { formatPercent, formatQty, grossMargin, parseQty, unitLabel } from "@/lib/products";
import { discountOf, lineTotal, moneyText, priceWithDiscount } from "@/lib/proposals";
import { cn, formatBRL } from "@/lib/utils/format";
import { marginText, ProductPhoto } from "../produtos/parts";
import { quoteAction, saveProposalAction, searchProductsAction, type PickedProduct } from "./actions";

export type Line = PickedProduct & { quantity: string; unitPrice: string; /** preço mudado à mão: não acompanha mais o do cliente */ custom: boolean };
export type Targets = { label: string; options: { id: string; name: string }[] }[];
type Terms = { valid_until: string; payment_terms: string; delivery_terms: string; conditions: string; shipping_amount: string };
const num = (n: number | null) => (n === null || Number.isNaN(n) ? 0 : n);
const percentText = (n: number) => (n ? n.toLocaleString("pt-BR", { maximumFractionDigits: 2 }) : "");

export function ProposalEditor({ id, target: initialTarget, party, targets, lines: initialLines, terms: initialTerms, limit, canApprove, back, asOrder }: {
  id?: string; target: string; /** já definido: não muda ao editar */ party?: string; targets: Targets; lines: Line[]; terms: Terms;
  limit: number | null; canApprove: boolean; back: string; /** Novo pedido: salva a proposta e já gera o pedido */ asOrder?: boolean;
}) {
  const [state, save, pending] = useActionState<ActionState, Parameters<typeof saveProposalAction>[1]>(saveProposalAction, {});
  const [target, setTarget] = useState(initialTarget);
  const [lines, setLines] = useState(initialLines);
  const [terms, setTerms] = useState(initialTerms);
  const [adding, setAdding] = useState(false);
  const [everything, setEverything] = useState("");
  const [quoting, startQuote] = useTransition();
  // O aviso de um campo some quando a pessoa mexe nele.
  const [fixed, setFixed] = useState<{ state: ActionState; keys: string[] }>({ state, keys: [] });
  const touch = (...keys: string[]) => setFixed((f) => ({ state, keys: f.state === state ? [...f.keys, ...keys] : keys }));
  const err = Object.fromEntries(Object.entries(state.fields ?? {}).filter(([k]) => fixed.state !== state || !fixed.keys.includes(k)));
  const change = (productId: string, next: Partial<Line>) => {
    const i = lines.findIndex((l) => l.id === productId);
    touch(...("quantity" in next ? [`items.${i}.quantity`] : []), ...("unitPrice" in next ? [`items.${i}.unit_price`] : []));
    setLines((all) => all.map((l) => (l.id === productId ? { ...l, ...next } : l)));
  };
  const term = (name: keyof Terms) => ({ id: name, name, value: terms[name], onChange: (e: { target: { value: string } }) => { touch(name); setTerms((t) => ({ ...t, [name]: e.target.value })); }, "aria-invalid": Boolean(err[name]) });

  // Cliente ou quantidade mudou: busca os preços dele (nível, promoções e faixas de quantidade).
  const asked = JSON.stringify([target, lines.map((l) => [l.id, parseQty(l.quantity)])]);
  const done = useRef("");
  useEffect(() => {
    if (!lines.length || done.current === asked) return;
    const timer = setTimeout(() => startQuote(async () => {
      const items = lines.map((l) => ({ product_id: l.id, quantity: num(parseQty(l.quantity)) || 1 }));
      const prices = await quoteAction(target, items).catch(() => null);
      if (!prices) return; // sem conexão: o banco recalcula ao salvar
      done.current = asked;
      setLines((all) => all.map((l) => { const price = prices[l.id]; return price === undefined ? l : { ...l, price, unitPrice: l.custom ? l.unitPrice : moneyText(price) }; }));
    }), 350);
    return () => clearTimeout(timer);
  }, [asked]); // eslint-disable-line react-hooks/exhaustive-deps -- "asked" resume cliente, produtos e quantidades

  function add(p: PickedProduct) {
    setAdding(false); touch("items");
    if (!lines.some((l) => l.id === p.id)) setLines((all) => [...all, { ...p, quantity: String(p.min).replace(".", ","), unitPrice: moneyText(p.price), custom: false }]);
  }
  function discountAll() {
    const percent = Number(everything.replace("%", "").replace(",", "."));
    if (!everything.trim() || Number.isNaN(percent) || percent < 0 || percent >= 100) return;
    setLines((all) => all.map((l) => ({ ...l, unitPrice: moneyText(priceWithDiscount(l.price, percent)), custom: percent > 0 })));
  }
  function submit(event: React.FormEvent) {
    event.preventDefault();
    startTransition(() => save({ ...(id && { id }), ...(asOrder && { order: true }), target, ...terms, items: lines.map((l) => ({ product_id: l.id, quantity: l.quantity, unit_price: l.custom ? l.unitPrice : null })) }));
  }

  const rows = lines.map((l) => { const quantity = num(parseQty(l.quantity)); const price = num(parseMoney(l.unitPrice)); return { quantity, price, list: l.price, cost: l.cost }; });
  const items = rows.reduce((n, r) => n + lineTotal(r.price, r.quantity), 0);
  const list = rows.reduce((n, r) => n + lineTotal(r.list, r.quantity), 0);
  const biggest = Math.max(0, ...rows.map((r) => discountOf(r.list, r.price)));
  const knowsCost = rows.length > 0 && rows.every((r) => r.cost !== null);
  const margin = knowsCost ? grossMargin(items, rows.reduce((n, r) => n + r.cost! * r.quantity, 0)) : null;
  const shipping = num(parseMoney(terms.shipping_amount));
  const above = limit !== null && biggest > limit;

  return (
    <form onSubmit={submit} noValidate className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_20rem]">
      <div className="min-w-0 space-y-5">
        {state.error && <Alert tone="error">{state.error}</Alert>}
        {Object.keys(err).length > 0 && <Alert tone="error">{err.items ?? "Revise os campos destacados."}</Alert>}
        <Card className="p-5">
          {party ? <><p className="text-sm text-neutral-600">Proposta para</p><p className="break-words font-semibold text-navy-950">{party}</p></> : (
            <Field label={asOrder ? "Cliente" : "Para quem é a proposta"} htmlFor="target" error={err.target}>
              <Select id="target" value={target} onChange={(e) => { touch("target"); setTarget(e.target.value); }} aria-invalid={Boolean(err.target)}>
                <option value="">Escolha</option>
                {targets.map((g) => <optgroup key={g.label} label={g.label}>{g.options.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}</optgroup>)}
              </Select>
            </Field>
          )}
        </Card>
        <Card className="p-5">
          <div className="flex items-center justify-between gap-3">
            <h2 className="flex items-center gap-2 font-semibold text-navy-950">Produtos {quoting && <Loader2 aria-label="Buscando preços" className="h-4 w-4 animate-spin text-neutral-500" />}</h2>
            {lines.length > 0 && <Button type="button" size="sm" variant="outline" onClick={() => setAdding(true)}><Plus aria-hidden className="h-4 w-4" /> Adicionar</Button>}
          </div>
          {!lines.length && (
            <button type="button" onClick={() => setAdding(true)} className={cn("mt-4 grid w-full place-items-center gap-2 rounded-2xl border-2 border-dashed py-9 text-sm font-medium text-navy-950 transition hover:border-accent-600 hover:bg-accent-50 active:scale-[0.99]", err.items ? "border-red-500" : "border-neutral-300")}>
              <span aria-hidden className="grid h-11 w-11 place-items-center rounded-2xl bg-accent-500"><Plus className="h-5 w-5" /></span>Adicionar produto
            </button>
          )}
          <ul className="divide-y divide-neutral-100">
            {lines.map((l, i) => {
              const { quantity, price } = rows[i]!;
              const itemMargin = l.cost === null ? null : grossMargin(price, l.cost);
              return (
                <li key={l.id} className="animate-enter py-4">
                  <div className="flex items-start gap-3">
                    <ProductPhoto path={l.cover} alt="" className="w-14 shrink-0 rounded-xl" />
                    <div className="min-w-0 flex-1">
                      <p className="break-words text-sm font-semibold text-navy-950">{l.name}</p>
                      <p className="text-xs text-neutral-600">{l.sku} · {formatBRL(l.price)} por {unitLabel(l.unit)}</p>
                      {quantity > l.available && <p className="mt-0.5 text-xs font-medium text-amber-800">{l.available > 0 ? `Só há ${formatQty(l.available, l.unit)} no estoque` : "Sem estoque agora"}</p>}
                    </div>
                    <button type="button" aria-label={`Retirar ${l.name}`} onClick={() => { touch(...Object.keys(err).filter((k) => k.startsWith("items."))); setLines((all) => all.filter((x) => x.id !== l.id)); }} className="-mr-2 -mt-1 shrink-0 rounded-xl p-2 text-neutral-500 transition hover:bg-red-50 hover:text-red-700 active:scale-90"><Trash2 aria-hidden className="h-[1.125rem] w-[1.125rem]" /></button>
                  </div>
                  <div className="mt-3 grid grid-cols-3 gap-2.5">
                    <Field label="Quantidade" htmlFor={`q-${l.id}`} error={err[`items.${i}.quantity`]}>
                      <Input id={`q-${l.id}`} inputMode="decimal" autoComplete="off" value={l.quantity} onChange={(e) => change(l.id, { quantity: e.target.value })} aria-invalid={Boolean(err[`items.${i}.quantity`])} />
                    </Field>
                    <Field label="Desconto (%)" htmlFor={`d-${l.id}`}>
                      <DiscountInput id={`d-${l.id}`} value={discountOf(l.price, price)} onChange={(percent) => change(l.id, { unitPrice: moneyText(priceWithDiscount(l.price, percent)), custom: percent > 0 })} />
                    </Field>
                    <Field label="Preço (R$)" htmlFor={`p-${l.id}`} error={err[`items.${i}.unit_price`]}>
                      <Input id={`p-${l.id}`} inputMode="decimal" autoComplete="off" value={l.unitPrice} onChange={(e) => change(l.id, { unitPrice: e.target.value, custom: true })} aria-invalid={Boolean(err[`items.${i}.unit_price`])} />
                    </Field>
                  </div>
                  <p className="mt-2 flex justify-between gap-3 text-sm">
                    <span className={itemMargin !== null && itemMargin < 0 ? "font-medium text-red-700" : "text-neutral-600"}>{itemMargin !== null && price > 0 && marginText(itemMargin)}</span>
                    <span className="font-semibold tabular-nums text-navy-950">{formatBRL(lineTotal(price, quantity))}</span>
                  </p>
                </li>
              );
            })}
          </ul>
          {lines.length > 1 && (
            <div className="flex items-end gap-2.5 border-t border-neutral-100 pt-4">
              <Field label="Mesmo desconto em tudo (%)" htmlFor="everything" className="flex-1"><Input id="everything" inputMode="decimal" autoComplete="off" value={everything} onChange={(e) => setEverything(e.target.value)} /></Field>
              <Button type="button" variant="outline" onClick={discountAll}>Aplicar</Button>
            </div>
          )}
        </Card>
        <Card className="p-5">
          <h2 className="font-semibold text-navy-950">Condições</h2>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            {!asOrder && <Field label="Vale até" htmlFor="valid_until" error={err.valid_until}><Input type="date" {...term("valid_until")} /></Field>}
            <Field label="Frete (R$)" htmlFor="shipping_amount" error={err.shipping_amount} hint="Em branco, sem frete cobrado."><Input inputMode="decimal" placeholder="0,00" {...term("shipping_amount")} /></Field>
            <Field label="Pagamento" htmlFor="payment_terms" error={err.payment_terms}><Input maxLength={200} placeholder="28 dias no boleto" {...term("payment_terms")} /></Field>
            <Field label="Entrega" htmlFor="delivery_terms" error={err.delivery_terms}><Input maxLength={200} placeholder="5 dias úteis" {...term("delivery_terms")} /></Field>
            <Field label="Observações para o cliente" htmlFor="conditions" error={err.conditions} className="sm:col-span-2"><textarea rows={3} maxLength={2000} className={inputClass} {...term("conditions")} /></Field>
          </div>
        </Card>
      </div>
      <Card className="p-5 lg:sticky lg:top-20">
        <dl className="space-y-2.5 text-sm">
          {list > items && <><Row label="Sem desconto">{formatBRL(list)}</Row><Row label={`Desconto de ${formatPercent(discountOf(list, items))}`}>−{formatBRL(list - items)}</Row></>}
          {shipping > 0 && <Row label="Frete">{formatBRL(shipping)}</Row>}
          {margin !== null && <Row label="Margem bruta"><span className={margin < 0 ? "text-red-700" : undefined}>{formatPercent(margin)}</span></Row>}
        </dl>
        <div aria-live="polite" className="flex items-end justify-between gap-3 pt-3"><span className="pb-0.5 text-sm text-neutral-600">Total</span><span className="text-2xl font-semibold tabular-nums tracking-tight text-navy-950">{formatBRL(items + shipping)}</span></div>
        {above && <Alert tone="warning" className="mt-4">{canApprove ? `Passa do limite de ${formatPercent(limit)}, mas você pode aprovar.` : `Há desconto acima de ${formatPercent(limit)}. ${asOrder ? "O pedido" : "A proposta"} vai precisar de aprovação.`}</Alert>}
        <Button size="lg" className="mt-4 w-full" disabled={pending}>{pending ? "Salvando…" : asOrder ? "Criar pedido" : "Salvar proposta"}</Button>
        <ButtonLink href={back} variant="ghost" className="mt-2 w-full">Cancelar</ButtonLink>
      </Card>
      {adding && <Picker chosen={lines.map((l) => l.id)} onPick={add} onClose={() => setAdding(false)} />}
    </form>
  );
}

const Row = ({ label, children }: { label: string; children: React.ReactNode }) => <div className="animate-enter flex justify-between gap-3"><dt className="text-neutral-600">{label}</dt><dd className="font-medium tabular-nums text-neutral-900">{children}</dd></div>;

/** O preço é o dado; o percentual acompanha. Enquanto a pessoa digita, vale o texto dela. */
function DiscountInput({ id, value, onChange }: { id: string; value: number; onChange: (percent: number) => void }) {
  const [typing, setTyping] = useState<string | null>(null);
  return (
    <Input id={id} inputMode="decimal" autoComplete="off" placeholder="0" value={typing ?? percentText(value)} onBlur={() => setTyping(null)}
      onChange={(e) => {
        setTyping(e.target.value);
        const n = Number(e.target.value.replace("%", "").replace(",", ".") || 0);
        if (n >= 0 && n < 100) onChange(n);
      }} />
  );
}

function Picker({ chosen, onPick, onClose }: { chosen: string[]; onPick: (p: PickedProduct) => void; onClose: () => void }) {
  const [q, setQ] = useState("");
  const [found, setFound] = useState<PickedProduct[] | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let current = true;
    const timer = setTimeout(async () => {
      try { const list = await searchProductsAction(q); if (current) { setFound(list); setFailed(false); } } catch { if (current) setFailed(true); }
    }, q ? 300 : 0);
    return () => { current = false; clearTimeout(timer); };
  }, [q]);
  return (
    <Sheet title="Adicionar produto" onClose={onClose}>
      <div className="relative">
        <Search aria-hidden className="pointer-events-none absolute left-3.5 top-3 h-[1.125rem] w-[1.125rem] text-neutral-500" />
        <Input aria-label="Buscar produto" autoFocus autoComplete="off" placeholder="Nome ou código" value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") e.preventDefault(); }} className="pl-10" />
      </div>
      <div className="mt-3 h-[52dvh] overflow-y-auto overscroll-contain">
        {failed ? <p role="alert" className="py-6 text-center text-sm text-red-700">Sem conexão. Tente de novo.</p>
          : found === null ? <p className="py-6 text-center text-sm text-neutral-600">Buscando…</p>
          : !found.length ? <p className="py-6 text-center text-sm text-neutral-600">{q ? "Nenhum produto encontrado." : "Nenhum produto ativo. Cadastre em Produtos e categorias."}</p>
          : (
            <ul className="divide-y divide-neutral-100">
              {found.map((p) => {
                const already = chosen.includes(p.id);
                return (
                  <li key={p.id}>
                    <button type="button" disabled={already} onClick={() => onPick(p)} className="group flex w-full items-center gap-3 py-3 text-left text-sm transition active:scale-[0.98] disabled:opacity-50">
                      <ProductPhoto path={p.cover} alt="" className="w-12 shrink-0 rounded-xl" />
                      <span className="min-w-0 flex-1"><span className="line-clamp-2 break-words font-medium text-navy-950">{p.name}</span>
                        <span className="block text-xs text-neutral-600">{already ? "Já está na proposta" : p.available > 0 ? `${formatQty(p.available, p.unit)} no estoque` : "Sem estoque agora"}</span></span>
                      <span className="shrink-0 font-semibold tabular-nums text-navy-950">{formatBRL(p.price)}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
      </div>
    </Sheet>
  );
}
