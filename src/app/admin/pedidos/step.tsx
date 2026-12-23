"use client";

import { useState, useTransition } from "react";
import { Check, CircleAlert, PackageCheck, PackageOpen, Truck } from "lucide-react";
import { Alert, Button, Field, Input, inputClass } from "@/components/ui";
import { Sheet } from "@/components/ui/sheet";
import type { ActionState } from "@/lib/actions/result";
import { nextStep, type OrderStatus } from "@/lib/orders";
import { cn } from "@/lib/utils/format";
import { advanceOrderAction, openIssueAction, resolveIssueAction } from "./actions";

export type StepOrder = { id: string; number: string; party: string; status: OrderStatus; pickup: boolean; hasAddress: boolean; issue: string | null; carrier: string | null; tracking: string | null };
export type Moved = { text: string; undo?: () => Promise<ActionState> };
export const offline = (): ActionState => ({ error: "Sem conexão. Nada foi alterado." });
const chip = (on: boolean) => cn("rounded-full px-3.5 py-2 text-sm font-medium transition active:scale-95", on ? "bg-accent-500 text-navy-950" : "bg-neutral-100 text-neutral-800 hover:bg-neutral-200");

/** Botão da próxima etapa, usado na ficha do pedido e na Distribuição. */
export function StepButton({ order: o, className, onDone, onError }: { order: StepOrder; className: string; onDone: (m: Moved) => void; onError: (text: string) => void }) {
  const [panel, setPanel] = useState<"ship" | "solve" | null>(null);
  const [carrier, setCarrier] = useState(o.carrier ?? "");
  const [tracking, setTracking] = useState(o.tracking ?? "");
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  const next = nextStep(o.status, o.pickup);

  const go = (extra?: { carrier: string; tracking: string }) => start(async () => {
    const r = await advanceOrderAction(o.id, o.status, next!.to, `${o.number}: ${next!.done}.`, extra?.carrier, extra?.tracking).catch(offline);
    start(() => {
      if (r.error) { if (extra) setError(r.error); else onError(r.error); return; }
      setPanel(null);
      onDone({ text: r.message!, undo: () => advanceOrderAction(o.id, next!.to, o.status, `${o.number} voltou uma etapa.`) });
    });
  });
  const icon = o.issue ? <CircleAlert aria-hidden className="h-[1.125rem] w-[1.125rem]" /> : next?.to === "picking" ? <PackageOpen aria-hidden className="h-[1.125rem] w-[1.125rem]" /> : next?.to === "ready" ? <PackageCheck aria-hidden className="h-[1.125rem] w-[1.125rem]" />
    : next?.to === "shipped" ? <Truck aria-hidden className="h-[1.125rem] w-[1.125rem]" /> : <Check aria-hidden className="h-[1.125rem] w-[1.125rem]" />;
  if (!o.issue && !next) return null;
  return (
    <>
      <button type="button" disabled={pending} className={className} onClick={() => { setError(""); if (o.issue) setPanel("solve"); else if (next!.to === "shipped") setPanel("ship"); else go(); }}>
        {icon}{pending && !panel ? "Salvando…" : o.issue ? "Resolver ocorrência" : next!.label}
      </button>
      {panel === "ship" && (
        <Sheet title={`Enviar ${o.number}`} subtitle={o.party} onClose={() => setPanel(null)}>
          <form noValidate className="space-y-4" onSubmit={(e) => { e.preventDefault(); go({ carrier, tracking }); }}>
            {error ? <Alert tone="error">{error}</Alert> : !o.hasAddress && <Alert tone="warning">Falta o endereço. Abra o pedido e preencha em Entrega.</Alert>}
            <p className="text-sm text-neutral-700">A mercadoria sai do estoque agora.</p>
            <Field label="Quem leva" htmlFor="carrier" hint="Transportadora, motoboy ou entrega própria. Opcional."><Input id="carrier" maxLength={80} autoComplete="off" value={carrier} onChange={(e) => setCarrier(e.target.value)} /></Field>
            <Field label="Código de rastreio" htmlFor="tracking" hint="Opcional."><Input id="tracking" maxLength={80} autoComplete="off" value={tracking} onChange={(e) => setTracking(e.target.value)} /></Field>
            <Button size="lg" className="w-full" disabled={pending || !o.hasAddress}><Truck aria-hidden className="h-5 w-5" />{pending ? "Salvando…" : "Marcar como enviado"}</Button>
          </form>
        </Sheet>
      )}
      {panel === "solve" && <SolveSheet order={o} onClose={() => setPanel(null)} onDone={(m) => { setPanel(null); onDone(m); }} />}
    </>
  );
}

function SolveSheet({ order: o, onClose, onDone }: { order: StepOrder; onClose: () => void; onDone: (m: Moved) => void }) {
  const [returned, setReturned] = useState(false);
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  const left = o.status === "shipped" || o.status === "delivered";
  return (
    <Sheet title="Como foi resolvido?" subtitle={`${o.number}: ${o.issue}`} onClose={onClose}>
      <form noValidate className="space-y-4" onSubmit={(e) => { e.preventDefault(); start(async () => {
        const r = await resolveIssueAction(o.id, note, returned).catch(offline);
        start(() => { if (r.error) setError(r.error); else onDone({ text: r.message! }); });
      }); }}>
        {left && (
          <div role="group" aria-label="Resultado" className="grid gap-2">
            {([[false, "Resolvido, o pedido continua", "Volta para a etapa em que estava."], [true, "A mercadoria voltou toda", "Entra no estoque e a venda é cancelada."]] as const).map(([v, title, text]) => (
              <button key={title} type="button" aria-pressed={returned === v} onClick={() => setReturned(v)} className={cn("flex items-start gap-3 rounded-2xl border p-3.5 text-left text-sm transition active:scale-[0.98]", returned === v ? "border-accent-600 bg-accent-50" : "border-neutral-200 hover:bg-neutral-50")}>
                <span aria-hidden className={cn("mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full border", returned === v ? "border-accent-600 bg-accent-500" : "border-neutral-300")}>{returned === v && <Check className="animate-pop h-3 w-3" strokeWidth={3} />}</span>
                <span><span className="block font-medium text-navy-950">{title}</span><span className="text-neutral-600">{text}</span></span>
              </button>
            ))}
          </div>
        )}
        <Field label="O que foi feito" htmlFor="solve" error={error || undefined}><textarea id="solve" rows={2} maxLength={500} value={note} onChange={(e) => { setNote(e.target.value); setError(""); }} aria-invalid={Boolean(error)} className={inputClass} /></Field>
        <Button size="lg" variant={returned ? "danger" : "primary"} className="w-full" disabled={pending}>{pending ? "Salvando…" : returned ? "Registrar devolução e cancelar" : "Marcar como resolvida"}</Button>
      </form>
    </Sheet>
  );
}

export function IssueSheet({ order: o, onClose, onDone }: { order: Pick<StepOrder, "id" | "number" | "party">; onClose: () => void; onDone: (m: Moved) => void }) {
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  return (
    <Sheet title="O que aconteceu?" subtitle={`${o.number} · ${o.party}`} onClose={onClose}>
      <form noValidate className="space-y-4" onSubmit={(e) => { e.preventDefault(); start(async () => {
        const r = await openIssueAction(o.id, reason).catch(offline);
        start(() => { if (r.error) setError(r.error); else onDone({ text: r.message! }); });
      }); }}>
        <div className="flex flex-wrap gap-2">{["Cliente ausente", "Endereço errado", "Produto com defeito", "Produto trocado", "Faltou produto", "Recusou a entrega", "Atraso no envio"].map((r) => <button key={r} type="button" aria-pressed={reason === r} onClick={() => { setReason(r); setError(""); }} className={chip(reason === r)}>{r}</button>)}</div>
        <Field label="Detalhes" htmlFor="issue" error={error || undefined}><textarea id="issue" rows={2} maxLength={500} value={reason} onChange={(e) => { setReason(e.target.value); setError(""); }} aria-invalid={Boolean(error)} className={inputClass} /></Field>
        <p className="text-xs text-neutral-600">O pedido fica parado até alguém resolver. O responsável pela venda é avisado.</p>
        <Button size="lg" className="w-full" disabled={pending}>{pending ? "Salvando…" : "Registrar ocorrência"}</Button>
      </form>
    </Sheet>
  );
}
export { chip };
