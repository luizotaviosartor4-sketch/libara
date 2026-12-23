"use client";

import { startTransition, useActionState, useEffect, useState, useTransition } from "react";
import { ArrowDownLeft, ArrowUpRight, BookmarkPlus, ClipboardCheck } from "lucide-react";
import { Alert, Button, Field, Input, inputClass, Select } from "@/components/ui";
import { Sheet } from "@/components/ui/sheet";
import { Toast, type Notice } from "@/components/ui/toast";
import type { ActionState } from "@/lib/actions/result";
import { parseMoney } from "@/lib/crm/leads";
import { formatQty, parseQty, unitLabel } from "@/lib/products";
import { averageCost, OUT_REASONS } from "@/lib/stock";
import { cn, formatBRL } from "@/lib/utils/format";
import type { Option } from "../../aquisicao/options";
import { registerStockAction, releaseReservationAction, reserveStockAction, undoStockAction } from "../actions";

type Mode = "in" | "out" | "count" | "reserve";
export type StockProduct = { id: string; name: string; unit: string; stock: number; available: number; cost: number | null };
const BUTTONS = [["in", "Entrada", ArrowDownLeft], ["out", "Saída", ArrowUpRight], ["count", "Contagem", ClipboardCheck], ["reserve", "Reservar", BookmarkPlus]] as const;

export function StockButtons({ product, suppliers, mainSupplier, customers, canMove, canReserve }: {
  product: StockProduct; suppliers: Option[]; mainSupplier: string; customers: Option[] | null; canMove: boolean; canReserve: boolean;
}) {
  const [mode, setMode] = useState<Mode | null>(null);
  const [notice, setNotice] = useState<Notice | null>(null);
  const buttons = BUTTONS.filter(([m]) => (m === "reserve" ? canReserve : canMove));
  if (!buttons.length) return null;
  const close = () => setMode(null);
  const saved = (text: string) => { close(); setNotice({ key: Date.now(), text }); };
  return (
    <>
      <div className={cn("mt-6 grid max-w-xl gap-2", buttons.length > 1 ? "grid-cols-2 sm:grid-cols-4" : "grid-cols-2")}>
        {buttons.map(([m, label, Icon], i) => (
          <button key={m} type="button" onClick={() => setMode(m)}
            className={cn("flex h-12 items-center justify-center gap-2 rounded-xl px-3 text-sm font-semibold transition duration-200 active:scale-95",
              i === 0 ? "bg-accent-500 text-navy-950 hover:bg-accent-400" : "bg-white/10 text-white ring-1 ring-inset ring-white/15 hover:bg-white/20")}>
            <Icon aria-hidden className="h-[1.125rem] w-[1.125rem]" />{label}
          </button>
        ))}
      </div>
      {mode === "reserve" ? <ReserveSheet product={product} customers={customers} onClose={close} onSaved={saved} />
        : mode && <MoveSheet key={mode} mode={mode} product={product} suppliers={suppliers} mainSupplier={mainSupplier} onClose={close} onSaved={saved} />}
      <Toast notice={notice} onClose={() => setNotice(null)} />
    </>
  );
}

function useSave(action: (prev: ActionState, data: FormData) => Promise<ActionState>, onSaved: (text: string) => void) {
  const [state, run, pending] = useActionState<ActionState, FormData>(action, {});
  useEffect(() => { if (state.ok) onSaved(state.message!); }, [state]); // eslint-disable-line react-hooks/exhaustive-deps -- só quando salva
  const submit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    startTransition(() => run(data));
  };
  return { state, err: state.fields ?? {}, pending, submit };
}

const TITLE = { in: "Entrada de mercadoria", out: "Saída de mercadoria", count: "Contagem do estoque" };
const IN_KINDS = [["purchase", "Compra"], ["return", "Devolução de cliente"], ["other_in", "Outra"]] as const;

function MoveSheet({ mode, product, suppliers, mainSupplier, onClose, onSaved }: {
  mode: "in" | "out" | "count"; product: StockProduct; suppliers: Option[]; mainSupplier: string; onClose: () => void; onSaved: (text: string) => void;
}) {
  const { state, err, pending, submit } = useSave(registerStockAction, onSaved);
  const [request] = useState(() => crypto.randomUUID()); // o mesmo envio, repetido, vale uma vez só
  const [inKind, setInKind] = useState<(typeof IN_KINDS)[number][0]>("purchase");
  const [quantity, setQuantity] = useState("");
  const [cost, setCost] = useState("");
  const kind = mode === "in" ? inKind : mode;
  const n = parseQty(quantity);
  const paid = parseMoney(cost);
  const valid = n !== null && !Number.isNaN(n);
  const after = !valid ? null : mode === "count" ? n : mode === "out" ? product.stock - n : product.stock + n;
  const diff = after === null ? 0 : after - product.stock;
  return (
    <Sheet title={TITLE[mode]} subtitle={product.name} onClose={onClose}>
      <form onSubmit={submit} noValidate className="space-y-4">
        {(state.error || err.request) && <Alert tone="error">{state.error ?? err.request}</Alert>}
        <input type="hidden" name="product_id" value={product.id} />
        <input type="hidden" name="unit" value={product.unit} />
        <input type="hidden" name="request" value={request} />
        <input type="hidden" name="kind" value={kind} />
        {mode === "in" && (
          <div role="radiogroup" aria-label="Tipo de entrada" className="grid grid-cols-[auto_1fr_auto] gap-1 rounded-xl bg-neutral-100 p-1 text-sm">
            {IN_KINDS.map(([k, label]) => (
              <button key={k} type="button" role="radio" aria-checked={inKind === k} onClick={() => setInKind(k)}
                className={cn("rounded-lg px-3 py-2 font-medium transition duration-200", inKind === k ? "bg-white text-navy-950 shadow-sm" : "text-neutral-700 hover:text-navy-950")}>{label}</button>
            ))}
          </div>
        )}
        <Field label={mode === "count" ? "Quanto há de verdade" : "Quantidade"} htmlFor="quantity" error={err.quantity} hint={mode === "count" ? "Conte na prateleira, incluindo o que está reservado." : undefined}>
          <div className="relative">
            <Input id="quantity" name="quantity" inputMode="decimal" autoFocus autoComplete="off" value={quantity} onChange={(e) => setQuantity(e.target.value)} aria-invalid={Boolean(err.quantity)} className="pr-20 text-lg font-semibold tabular-nums" />
            <span aria-hidden className="pointer-events-none absolute inset-y-0 right-4 grid place-items-center text-sm text-neutral-600">{unitLabel(product.unit, valid ? n : 2)}</span>
          </div>
        </Field>
        {kind === "purchase" && (
          <>
            <Field label="Custo de cada um (R$)" htmlFor="unit_cost" error={err.unit_cost} hint="Para o estoque que você já tinha, informe quanto pagou.">
              <Input id="unit_cost" name="unit_cost" inputMode="decimal" autoComplete="off" placeholder="60,00" value={cost} onChange={(e) => setCost(e.target.value)} aria-invalid={Boolean(err.unit_cost)} />
            </Field>
            {suppliers.length > 0 && (
              <Field label="Fornecedor" htmlFor="supplier_id" error={err.supplier_id}>
                <Select id="supplier_id" name="supplier_id" defaultValue={mainSupplier}><option value="">Não informado</option>{suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</Select>
              </Field>
            )}
          </>
        )}
        {mode === "out" && (
          <Field label="Motivo" htmlFor="reason" error={err.reason}>
            <Select id="reason" name="reason" defaultValue="" aria-invalid={Boolean(err.reason)}><option value="">Escolha</option>{OUT_REASONS.map(([k, label]) => <option key={k} value={k}>{label}</option>)}</Select>
          </Field>
        )}
        <Field label="Observação" htmlFor="note" error={err.note}>
          <textarea id="note" name="note" rows={2} maxLength={500} placeholder={mode === "in" ? "Número da nota, lote" : mode === "out" ? "O que aconteceu" : "Quem contou, onde"} className={inputClass} />
        </Field>
        <div aria-live="polite" className={cn("rounded-2xl p-4 text-sm transition-colors duration-300", after !== null && after < 0 ? "bg-red-50" : "bg-neutral-50")}>
          <div className="flex items-center justify-between gap-3">
            <span className="text-neutral-700">Saldo</span>
            <span className="font-semibold tabular-nums text-navy-950">{formatQty(product.stock, product.unit)}{after !== null && <> → <span className={after < 0 ? "text-red-700" : undefined}>{formatQty(after, product.unit)}</span></>}</span>
          </div>
          {mode === "count" && after !== null && <p className="mt-1 text-neutral-700">{diff === 0 ? "A contagem confere. Nada muda." : diff > 0 ? `Sobram ${formatQty(diff, product.unit)}.` : `Faltam ${formatQty(-diff, product.unit)}.`}</p>}
          {kind === "purchase" && valid && n > 0 && paid !== null && !Number.isNaN(paid) && (
            <>
              <div className="mt-1.5 flex justify-between gap-3"><span className="text-neutral-700">Total da compra</span><span className="font-medium tabular-nums text-navy-950">{formatBRL(n * paid)}</span></div>
              <div className="mt-1.5 flex justify-between gap-3"><span className="text-neutral-700">Custo médio</span><span className="font-medium tabular-nums text-navy-950">{product.cost !== null && product.stock > 0 && <>{formatBRL(product.cost)} → </>}{formatBRL(averageCost(product.stock, product.cost, n, paid))}</span></div>
            </>
          )}
        </div>
        <Button size="lg" className="w-full" disabled={pending}>{pending ? "Salvando…" : mode === "in" ? "Registrar entrada" : mode === "out" ? "Registrar saída" : "Registrar contagem"}</Button>
      </form>
    </Sheet>
  );
}

function ReserveSheet({ product, customers, onClose, onSaved }: { product: StockProduct; customers: Option[] | null; onClose: () => void; onSaved: (text: string) => void }) {
  const { state, err, pending, submit } = useSave(reserveStockAction, onSaved);
  return (
    <Sheet title="Reservar" subtitle={product.name} onClose={onClose}>
      <form onSubmit={submit} noValidate className="space-y-4">
        {state.error && <Alert tone="error">{state.error}</Alert>}
        <input type="hidden" name="product_id" value={product.id} />
        <Field label="Quantidade" htmlFor="quantity" error={err.quantity} hint={`Disponível: ${formatQty(Math.max(product.available, 0), product.unit)}.`}>
          <Input id="quantity" name="quantity" inputMode="decimal" autoFocus autoComplete="off" aria-invalid={Boolean(err.quantity)} />
        </Field>
        {customers && customers.length > 0 && (
          <Field label="Cliente" htmlFor="customer_id" error={err.customer_id}>
            <Select id="customer_id" name="customer_id" defaultValue=""><option value="">Outro, escrever abaixo</option>{customers.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</Select>
          </Field>
        )}
        <Field label={customers?.length ? "Observação" : "Para quem"} htmlFor="note" error={err.note}><Input id="note" name="note" maxLength={300} aria-invalid={Boolean(err.note)} /></Field>
        <Field label="Guardar até" htmlFor="until" error={err.until} hint="Opcional. Depois da data, a reserva fica marcada como vencida até alguém liberar.">
          <Input id="until" name="until" type="date" aria-invalid={Boolean(err.until)} />
        </Field>
        <Button size="lg" className="w-full" disabled={pending}>{pending ? "Salvando…" : "Reservar"}</Button>
      </form>
    </Sheet>
  );
}

/** Ação de uma linha, com confirmação no próprio lugar. */
function Confirm({ label, question, busy, run }: { label: string; question: string; busy: string; run: () => Promise<ActionState> }) {
  const [asking, setAsking] = useState(false);
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  if (!asking) return <button type="button" onClick={() => setAsking(true)} className="-m-2 shrink-0 p-2 font-medium text-accent-700 hover:underline">{label}</button>;
  return (
    <span className="animate-enter flex shrink-0 flex-col items-end gap-1 text-right">
      {error ? <span role="alert" className="max-w-56 font-medium text-red-700">{error}</span> : <span className="text-neutral-800">{question}</span>}
      <span className="flex gap-1">
        {!error && <Button type="button" size="sm" variant="outline" disabled={pending} onClick={() => start(async () => {
          const result = await run().catch((): ActionState => ({ error: "Sem conexão. Nada foi alterado." }));
          start(() => { if (result.error) setError(result.error); else setAsking(false); });
        })}>{pending ? busy : label}</Button>}
        <Button type="button" size="sm" variant="ghost" onClick={() => { setAsking(false); setError(""); }}>{error ? "Fechar" : "Cancelar"}</Button>
      </span>
    </span>
  );
}
export const UndoButton = ({ id }: { id: number }) => <Confirm label="Desfazer" question="Voltar o saldo?" busy="Desfazendo…" run={() => undoStockAction(id)} />;
export const ReleaseButton = ({ id }: { id: string }) => <Confirm label="Liberar" question="Liberar a reserva?" busy="Liberando…" run={() => releaseReservationAction(id)} />;
