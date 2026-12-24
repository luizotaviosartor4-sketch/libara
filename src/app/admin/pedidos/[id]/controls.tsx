"use client";

import { useRef, useState, useTransition } from "react";
import { BadgeCheck, CircleAlert, FileDown, MapPin, MessageCircle, Store, Undo2, X } from "lucide-react";
import { Alert, Badge, Button, Card, Field, Input, inputClass, Select } from "@/components/ui";
import { Confetti } from "@/components/ui/confetti";
import { Sheet } from "@/components/ui/sheet";
import { Toast, type Notice } from "@/components/ui/toast";
import type { ActionState } from "@/lib/actions/result";
import { parseMoney } from "@/lib/crm/leads";
import { ORDER_SITUATIONS, PAYMENT_METHODS, previousStep, readTerms, splitInstallments, type Address, type PaymentMethod } from "@/lib/orders";
import { dayText, moneyText, todayBR } from "@/lib/proposals";
import { cn, formatBRL, formatCEP, formatDate } from "@/lib/utils/format";
import { UF } from "@/lib/validation/uf";
import { addNoteAction, advanceOrderAction, cancelOrderAction, confirmOrderAction, receiveAction, reserveOrderAction, setDeliveryAction, setShippingAction, undoPaymentAction } from "../actions";
import { chip, IssueSheet, offline, StepButton, type Moved, type StepOrder } from "../step";

/** Uma ação por vez, com o aviso e os erros dela. */
function useAct() {
  const [pending, start] = useTransition();
  const act = (call: () => Promise<ActionState>, done: (r: ActionState) => void) => start(async () => { const r = await call().catch(offline); start(() => done(r)); });
  return [pending, act] as const;
}

const main = "flex h-12 items-center justify-center gap-2 rounded-xl px-4 text-sm font-semibold transition duration-200 active:scale-95 disabled:opacity-60";
const green = cn(main, "btn-shine bg-accent-500 text-navy-950 hover:bg-accent-400");
const glass = cn(main, "bg-white/10 text-white ring-1 ring-inset ring-white/15 hover:bg-white/20");
const icon = "h-[1.125rem] w-[1.125rem]";

export function OrderControls({ order: o, total, terms, canSell, canMove, blocked, whatsapp, message }: { order: StepOrder; total: number; terms: string | null; canSell: boolean; canMove: boolean; blocked: boolean; whatsapp: string | null; message: string }) {
  const [panel, setPanel] = useState<"confirm" | "cancel" | "issue" | null>(null);
  const [notice, setNotice] = useState<(Notice & { undo?: Moved["undo"] }) | null>(null);
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const [sold, setSold] = useState(false);
  const [pending, act] = useAct();
  const say = (m: Moved) => { setPanel(null); setNotice({ key: Date.now(), ...m }); };
  const fail = (text: string) => setNotice({ key: Date.now(), text, error: true });
  const back = previousStep(o.status, o.pickup);
  const live = o.status !== "pending" && o.status !== "cancelled";
  const wa = `${whatsapp ?? "https://wa.me/"}?text=${encodeURIComponent(message)}`;
  return (
    <>
      {sold && <Confetti onEnd={() => setSold(false)} />}
      <div className="mt-6 flex flex-wrap gap-2 [&>*]:grow sm:[&>*]:grow-0">
        {o.status === "pending" && canSell && !blocked && <button type="button" onClick={() => setPanel("confirm")} className={green}><BadgeCheck aria-hidden className={icon} />Confirmar venda</button>}
        {canMove && live && <StepButton key={o.status} order={o} className={green} onDone={say} onError={fail} />}
        <a href={wa} target="_blank" rel="noopener noreferrer" className={glass}><MessageCircle aria-hidden className={icon} />Avisar cliente</a>
        <button type="button" onClick={() => window.print()} className={glass}><FileDown aria-hidden className={icon} />PDF</button>
        {canMove && live && !o.issue && <button type="button" onClick={() => setPanel("issue")} className={glass}><CircleAlert aria-hidden className={icon} />Ocorrência</button>}
        {canMove && back && !o.issue && <button type="button" disabled={pending} className={glass} onClick={() => act(() => advanceOrderAction(o.id, o.status, back, `Voltou para "${ORDER_SITUATIONS[back].label}".`), (r) => (r.error ? fail(r.error) : say({ text: r.message! })))}><Undo2 aria-hidden className={icon} />Voltar etapa</button>}
        {((o.status === "pending" && (canSell || canMove)) || (canMove && ["confirmed", "picking", "ready"].includes(o.status))) && <button type="button" onClick={() => { setError(""); setReason(""); setPanel("cancel"); }} className={glass}><X aria-hidden className={icon} />Cancelar</button>}
      </div>
      {panel === "confirm" && <ConfirmSale id={o.id} subtitle={o.party} total={total} terms={terms} onClose={() => setPanel(null)} onDone={(text) => { setSold(true); say({ text }); }} />}
      {panel === "issue" && <IssueSheet order={o} onClose={() => setPanel(null)} onDone={say} />}
      {panel === "cancel" && (
        <Sheet title="Cancelar o pedido?" subtitle={`${o.number} · ${o.party}`} onClose={() => setPanel(null)}>
          <form noValidate className="space-y-4" onSubmit={(e) => { e.preventDefault(); act(() => cancelOrderAction(o.id, reason), (r) => (r.error ? setError(r.error) : say({ text: r.message! }))); }}>
            <p className="text-sm text-neutral-700">{o.status === "pending" ? "O estoque reservado é liberado." : "A venda sai do faturamento, as parcelas em aberto são canceladas e o estoque reservado é liberado."}</p>
            <Field label="Motivo" htmlFor="cancel" error={error || undefined}><textarea id="cancel" rows={2} maxLength={300} value={reason} onChange={(e) => { setReason(e.target.value); setError(""); }} aria-invalid={Boolean(error)} className={inputClass} /></Field>
            <Button size="lg" variant="danger" className="w-full" disabled={pending}>{pending ? "Salvando…" : "Cancelar pedido"}</Button>
          </form>
        </Sheet>
      )}
      <Toast notice={notice} onClose={() => setNotice(null)}>
        {notice?.undo && <Button type="button" size="sm" disabled={pending} onClick={() => act(notice.undo!, (r) => (r.error ? fail(r.error) : say({ text: r.message! })))}>Desfazer</Button>}
      </Toast>
    </>
  );
}

function ConfirmSale({ id, subtitle, total, terms, onClose, onDone }: { id: string; subtitle: string; total: number; terms: string | null; onClose: () => void; onDone: (text: string) => void }) {
  const hint = readTerms(terms);
  const toRows = (days: number[]) => (total > 0 ? splitInstallments(total, days).map((p) => ({ due_date: p.due_date, amount: moneyText(p.amount) })) : []);
  const [method, setMethod] = useState<PaymentMethod | "">(hint.method ?? "");
  const [rows, setRows] = useState(() => toRows(hint.days));
  const [state, setState] = useState<ActionState>({});
  const [pending, act] = useAct();
  const err = state.fields ?? {};
  const sum = rows.reduce((n, r) => n + (parseMoney(r.amount) || 0), 0);
  const off = Math.round((sum - total) * 100) / 100;
  const change = (i: number, next: Partial<(typeof rows)[number]>) => { setState({}); setRows((all) => all.map((r, k) => (k === i ? { ...r, ...next } : r))); };
  // Mudar a quantidade recomeça em meses: hoje ou em 30 dias, conforme a primeira parcela atual.
  const count = (n: number) => { setState({}); const first = rows[0] ? Math.max(0, Math.round((Date.parse(rows[0].due_date) - Date.parse(todayBR())) / 86_400_000)) || 0 : 0; setRows(toRows(Array.from({ length: n }, (_, i) => first + i * 30))); };
  return (
    <Sheet title="Confirmar a venda" subtitle={`${subtitle} · ${formatBRL(total)}`} onClose={onClose}>
      <form noValidate className="space-y-4" onSubmit={(e) => { e.preventDefault(); act(() => confirmOrderAction(id, { method, installments: rows }), (r) => (r.ok ? onDone(r.message!) : setState(r))); }}>
        {state.error && <Alert tone="error">{state.error}</Alert>}
        {terms && <p className="text-sm text-neutral-700">Combinado na proposta: <span className="font-medium text-navy-950">{terms}</span></p>}
        <div>
          <p id="method" className="text-sm font-medium text-neutral-700">Forma de pagamento</p>
          <div role="group" aria-labelledby="method" className="mt-2 flex flex-wrap gap-2">{Object.entries(PAYMENT_METHODS).map(([k, label]) => <button key={k} type="button" aria-pressed={method === k} onClick={() => { setMethod(k as PaymentMethod); setState({}); }} className={chip(method === k)}>{label}</button>)}</div>
          {err.method && <p className="mt-1.5 text-xs font-medium text-red-600">{err.method}</p>}
        </div>
        {rows.length > 0 && <>
          <Field label="Parcelas" htmlFor="count"><Select id="count" value={rows.length} onChange={(e) => count(Number(e.target.value))}>{Array.from({ length: 24 }, (_, i) => <option key={i} value={i + 1}>{i ? `${i + 1} vezes` : "1 vez"}</option>)}</Select></Field>
          <ul className="max-h-[32dvh] space-y-2 overflow-y-auto overscroll-contain p-1">
            {rows.map((r, i) => (
              <li key={i} className="animate-enter">
                <div className="grid grid-cols-[1.25rem_minmax(0,1.2fr)_minmax(0,1fr)] items-center gap-2">
                  <span aria-hidden className="text-sm tabular-nums text-neutral-600">{i + 1}</span>
                  <Input type="date" aria-label={`Vencimento da parcela ${i + 1}`} value={r.due_date} onChange={(e) => change(i, { due_date: e.target.value })} aria-invalid={Boolean(err[`installments.${i}.due_date`])} />
                  <Input inputMode="decimal" autoComplete="off" aria-label={`Valor da parcela ${i + 1}`} value={r.amount} onChange={(e) => change(i, { amount: e.target.value })} aria-invalid={Boolean(err[`installments.${i}.amount`])} className="text-right tabular-nums" />
                </div>
                {(err[`installments.${i}.due_date`] ?? err[`installments.${i}.amount`]) && <p className="mt-1 text-right text-xs font-medium text-red-600">{err[`installments.${i}.due_date`] ?? err[`installments.${i}.amount`]}</p>}
              </li>
            ))}
          </ul>
          {off !== 0 && <p role="alert" className="text-sm font-medium text-red-700">As parcelas somam {formatBRL(sum)}: {off > 0 ? "passam" : "faltam"} {formatBRL(Math.abs(off))}.</p>}
        </>}
        <Button size="lg" className="w-full" disabled={pending || off !== 0}><BadgeCheck aria-hidden className="h-5 w-5" />{pending ? "Confirmando…" : "Confirmar venda"}</Button>
        <p className="text-xs text-neutral-600">A venda entra no faturamento de hoje, a negociação é fechada no funil e o estoque é avisado para separar.</p>
      </form>
    </Sheet>
  );
}

export function ReserveButton({ id }: { id: string }) {
  const [notice, setNotice] = useState<Notice | null>(null);
  const [pending, act] = useAct();
  return <><Button type="button" size="sm" variant="outline" className="mt-3" disabled={pending} onClick={() => act(() => reserveOrderAction(id), (r) => setNotice({ key: Date.now(), text: r.error ?? r.message!, error: Boolean(r.error) }))}>{pending ? "Reservando…" : "Reservar o que chegou"}</Button><Toast notice={notice} onClose={() => setNotice(null)} /></>;
}

export function NoteForm({ id }: { id: string }) {
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const [pending, act] = useAct();
  return (
    <form noValidate className="mt-3 flex items-start gap-2" onSubmit={(e) => { e.preventDefault(); act(() => addNoteAction(id, note), (r) => { setError(r.error ?? ""); if (r.ok) setNote(""); }); }}>
      <div className="min-w-0 flex-1"><Input aria-label="Nova anotação" placeholder="Anotação só para a equipe" maxLength={1000} autoComplete="off" value={note} onChange={(e) => { setNote(e.target.value); setError(""); }} aria-invalid={Boolean(error)} />{error && <p className="mt-1 text-xs font-medium text-red-600">{error}</p>}</div>
      <Button variant="outline" className="h-[2.625rem]" disabled={pending}>{pending ? "…" : "Anotar"}</Button>
    </form>
  );
}

type Parcel = { id: string; due_date: string; amount: number; paid: number; open: number; status: string; label: string; paidAt: string | null };
export function PaymentCard({ installments, method, terms, canReceive, confirmed }: { installments: Parcel[]; method: string | null; terms: string | null; canReceive: boolean; confirmed: boolean }) {
  const [chosen, setChosen] = useState<Parcel | null>(null);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [pending, act] = useAct();
  const today = todayBR();
  const say = (r: ActionState) => setNotice({ key: Date.now(), text: r.error ?? r.message!, error: Boolean(r.error) });
  const paid = installments.reduce((n, p) => n + p.paid, 0);
  const total = installments.filter((p) => p.status !== "cancelled").reduce((n, p) => n + p.amount, 0);
  return (
    <Card className="p-5">
      <h2 className="font-semibold text-navy-950">Pagamento</h2>
      {!installments.length ? <p className="mt-2 text-sm text-neutral-600">{confirmed ? "Nada a receber." : terms ? `Combinado: ${terms}. As parcelas são criadas ao confirmar a venda.` : "As parcelas são criadas ao confirmar a venda."}</p> : <>
        <p className="mt-1 text-sm text-neutral-600">{method} · recebido <span className="font-semibold tabular-nums text-navy-950">{formatBRL(paid)}</span>{total > 0 && ` de ${formatBRL(total)}`}</p>
        {total > 0 && <span aria-hidden className="mt-3 block h-2 overflow-hidden rounded-full bg-neutral-100"><span className="animate-grow-x block h-full origin-left rounded-full bg-chart transition-[width] duration-500" style={{ width: `${Math.min(100, (paid / total) * 100)}%` }} /></span>}
        <ul className="mt-2 divide-y divide-neutral-100 text-sm">
          {installments.map((p) => (
            <li key={p.id} className="flex items-center justify-between gap-3 py-3">
              <div className="min-w-0">
                <p className="font-semibold tabular-nums text-navy-950">{formatBRL(p.amount)}</p>
                <p className="text-neutral-600">{p.label} · vence {dayText(p.due_date)}</p>
                <p className="mt-1">{p.status === "cancelled" ? <Badge tone="neutral">Cancelada</Badge> : p.status === "paid" ? <Badge tone="green">Paga em {formatDate(p.paidAt)}</Badge> : p.due_date < today ? <Badge tone="red">Atrasada{p.paid > 0 ? `, faltam ${formatBRL(p.open)}` : ""}</Badge> : p.paid > 0 && <Badge tone="amber">Faltam {formatBRL(p.open)}</Badge>}</p>
              </div>
              {canReceive && (p.open > 0 ? <Button type="button" size="sm" onClick={() => setChosen(p)}>Receber</Button>
                : p.status === "paid" && <Button type="button" size="sm" variant="ghost" disabled={pending} onClick={() => act(() => undoPaymentAction(p.id), say)}>Desfazer</Button>)}
            </li>
          ))}
        </ul>
      </>}
      {chosen && <ReceiveSheet parcel={chosen} onClose={() => setChosen(null)} onDone={(r) => { setChosen(null); say(r); }} />}
      <Toast notice={notice} onClose={() => setNotice(null)} />
    </Card>
  );
}
function ReceiveSheet({ parcel: p, onClose, onDone }: { parcel: Parcel; onClose: () => void; onDone: (r: ActionState) => void }) {
  const [amount, setAmount] = useState(moneyText(p.open));
  const [date, setDate] = useState(todayBR);
  const [state, setState] = useState<ActionState>({});
  const [pending, act] = useAct();
  return (
    <Sheet title="Registrar pagamento" subtitle={`${p.label} · vence ${dayText(p.due_date)}`} onClose={onClose}>
      <form noValidate className="space-y-4" onSubmit={(e) => { e.preventDefault(); act(() => receiveAction(p.id, amount, date), (r) => (r.ok ? onDone(r) : setState(r))); }}>
        {state.error && <Alert tone="error">{state.error}</Alert>}
        <div className="grid grid-cols-2 gap-3">
          <Field label="Valor (R$)" htmlFor="amount" error={state.fields?.amount}><Input id="amount" inputMode="decimal" autoComplete="off" value={amount} onChange={(e) => { setAmount(e.target.value); setState({}); }} aria-invalid={Boolean(state.fields?.amount)} /></Field>
          <Field label="Recebido em" htmlFor="date" error={state.fields?.date}><Input id="date" type="date" value={date} onChange={(e) => { setDate(e.target.value); setState({}); }} aria-invalid={Boolean(state.fields?.date)} /></Field>
        </div>
        <p className="text-xs text-neutral-600">Só registra aqui. O sistema não cobra nem movimenta sua conta no banco.</p>
        <Button size="lg" className="w-full" disabled={pending}>{pending ? "Salvando…" : "Registrar pagamento"}</Button>
      </form>
    </Sheet>
  );
}

export function DeliveryCard({ id, pickup, address, lines, contact, terms, carrier, tracking, canEdit }: { id: string; pickup: boolean; address: Address; lines: string[]; contact: string; terms: string | null; carrier: string | null; tracking: string | null; canEdit: boolean }) {
  const [editing, setEditing] = useState(false);
  const [retrieve, setRetrieve] = useState(pickup);
  const [state, setState] = useState<ActionState>({});
  const [notice, setNotice] = useState<Notice | null>(null);
  const [pending, act] = useAct();
  const form = useRef<HTMLFormElement>(null);
  const err = state.fields ?? {};
  const field = (name: keyof Address, label: string, className?: string, props?: React.InputHTMLAttributes<HTMLInputElement>) => (
    <Field label={label} htmlFor={name} error={err[name]} className={className}><Input id={name} name={name} defaultValue={name === "recipient" ? address.recipient ?? contact : name === "zip_code" ? formatCEP(address.zip_code ?? "") : address[name] ?? ""} aria-invalid={Boolean(err[name])} {...props} /></Field>
  );
  function submit(e: React.FormEvent) {
    e.preventDefault();
    const data = Object.fromEntries(new FormData(form.current!)) as Record<string, string>;
    act(() => setDeliveryAction(id, retrieve, data), (r) => { setState(r); if (r.ok) { setEditing(false); setNotice({ key: Date.now(), text: r.message! }); } });
  }
  return (
    <Card className="p-5">
      <div className="flex items-center justify-between gap-3"><h2 className="font-semibold text-navy-950">Entrega</h2>{canEdit && <Button type="button" size="sm" variant="outline" onClick={() => { setState({}); setRetrieve(pickup); setEditing(true); }}>{lines.length || pickup ? "Mudar" : "Preencher"}</Button>}</div>
      <div className="mt-3 flex items-start gap-3 text-sm">
        <span aria-hidden className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-neutral-100 text-neutral-700">{pickup ? <Store className="h-[1.125rem] w-[1.125rem]" /> : <MapPin className="h-[1.125rem] w-[1.125rem]" />}</span>
        <div className="min-w-0 break-words text-neutral-900">{pickup ? "O cliente retira" : lines.length ? <>{address.recipient && <p className="font-medium text-navy-950">{address.recipient}</p>}{lines.map((l) => <p key={l}>{l}</p>)}</> : <p className="font-medium text-amber-800">Falta o endereço de entrega</p>}</div>
      </div>
      <dl className="mt-3 space-y-2 text-sm empty:hidden">{([["Combinado", terms], ["Quem leva", carrier], ["Rastreio", tracking]] as const).filter(([, v]) => v).map(([k, v]) => <div key={k}><dt className="text-neutral-600">{k}</dt><dd className="select-all break-words text-neutral-900">{v}</dd></div>)}</dl>
      {editing && (
        <Sheet title="Entrega do pedido" onClose={() => setEditing(false)}>
          <form ref={form} noValidate onSubmit={submit} className="space-y-4" onChange={(e) => { const { name } = e.target as unknown as HTMLInputElement; if (err[name]) setState({ fields: Object.fromEntries(Object.entries(err).filter(([k]) => k !== name)) }); }}>
            {state.error && <Alert tone="error">{state.error}</Alert>}
            <div role="group" aria-label="Como o cliente recebe" className="flex gap-2">{([[false, "Entregar"], [true, "Cliente retira"]] as const).map(([v, l]) => <button key={l} type="button" aria-pressed={retrieve === v} onClick={() => setRetrieve(v)} className={cn(chip(retrieve === v), "flex-1")}>{l}</button>)}</div>
            {!retrieve && (
              <div className="grid max-h-[50dvh] grid-cols-6 gap-3 overflow-y-auto overscroll-contain p-1">
                {field("recipient", "Quem recebe", "col-span-6", { maxLength: 120 })}
                {field("zip_code", "CEP", "col-span-3", { inputMode: "numeric", maxLength: 9 })}
                <Field label="Estado" htmlFor="state" error={err.state} className="col-span-3"><Select id="state" name="state" defaultValue={address.state ?? ""} aria-invalid={Boolean(err.state)}><option value="">Escolha</option>{UF.map((u) => <option key={u}>{u}</option>)}</Select></Field>
                {field("street", "Rua", "col-span-4", { maxLength: 160 })}
                {field("number", "Número", "col-span-2", { maxLength: 20 })}
                {field("district", "Bairro", "col-span-3", { maxLength: 100 })}
                {field("city", "Cidade", "col-span-3", { maxLength: 100 })}
                {field("complement", "Complemento", "col-span-6", { maxLength: 80 })}
              </div>
            )}
            <Button size="lg" className="w-full" disabled={pending}>{pending ? "Salvando…" : "Salvar entrega"}</Button>
          </form>
        </Sheet>
      )}
      <Toast notice={notice} onClose={() => setNotice(null)} />
    </Card>
  );
}

/** Frete do pedido feito na loja, combinado antes de confirmar a venda. */
export function ShippingCard({ id, amount }: { id: string; amount: number }) {
  const [value, setValue] = useState(amount > 0 ? moneyText(amount) : "");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState<Notice | null>(null);
  const [pending, act] = useAct();
  return (
    <Card className="p-5">
      <form noValidate className="space-y-2" onSubmit={(e) => { e.preventDefault(); act(() => setShippingAction(id, value), (r) => { setError(r.error ?? ""); if (r.ok) setNotice({ key: Date.now(), text: r.message! }); }); }}>
        <Field label="Frete combinado (R$)" htmlFor="frete" error={error || undefined} hint="Soma no total do pedido. Depois de confirmar a venda, não muda mais.">
          <div className="flex gap-2"><Input id="frete" inputMode="decimal" autoComplete="off" placeholder="0,00" value={value} onChange={(e) => { setValue(e.target.value); setError(""); }} aria-invalid={Boolean(error)} /><Button variant="outline" className="h-[2.625rem]" disabled={pending}>{pending ? "…" : "Salvar"}</Button></div>
        </Field>
      </form>
      <Toast notice={notice} onClose={() => setNotice(null)} />
    </Card>
  );
}
