"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { Check, Copy, FileDown, MessageCircle, Pencil, RotateCcw, Send, ShieldCheck, ShoppingCart, Trash2, X } from "lucide-react";
import { Alert, Button, buttonClass, Field, inputClass } from "@/components/ui";
import { Sheet } from "@/components/ui/sheet";
import { Toast, type Notice } from "@/components/ui/toast";
import type { ActionState } from "@/lib/actions/result";
import type { Situation } from "@/lib/proposals";
import { cn } from "@/lib/utils/format";
import { closeProposalAction, createOrderAction, deleteProposalAction, reopenProposalAction, reviewProposalAction, reviseProposalAction, sendProposalAction } from "../actions";

type Panel = "send" | "accept" | "reject" | "refuse" | "delete" | "reopen";
export function ProposalControls({ id, number, party, situation, needsApproval, canWrite, canApprove, whatsapp, message, order, isCustomer }: {
  id: string; number: string; party: string; situation: Situation; needsApproval: boolean; canWrite: boolean; canApprove: boolean; whatsapp: string | null; message: string;
  order: { id: string; number: string } | null; isCustomer: boolean;
}) {
  const [panel, setPanel] = useState<Panel | null>(null);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [error, setError] = useState("");
  const [reason, setReason] = useState("");
  const [pending, start] = useTransition();
  const open = (next: Panel) => { setError(""); setReason(""); setPanel(next); };
  const act = (call: () => Promise<ActionState>) => start(async () => {
    const result = await call().catch((e: unknown): ActionState => { if (String((e as { digest?: string })?.digest).startsWith("NEXT_REDIRECT")) throw e; return { error: "Sem conexão. Nada foi alterado." }; });
    // Redirecionou (nova versão, exclusão): a tela já está mudando.
    if (!result) return;
    start(() => {
      if (result.error) { if (panel) setError(result.error); else setNotice({ key: Date.now(), text: result.error, error: true }); return; }
      setPanel(null); setNotice({ key: Date.now(), text: result.message! });
    });
  });
  const copy = () => navigator.clipboard.writeText(message).then(() => setNotice({ key: Date.now(), text: "Texto copiado." }), () => setNotice({ key: Date.now(), text: "Não foi possível copiar.", error: true }));

  const asks = needsApproval && !canApprove;
  const draft = situation === "draft";
  const out = situation === "sent" || situation === "expired";
  const main = "flex h-12 items-center justify-center gap-2 rounded-xl px-4 text-sm font-semibold transition duration-200 active:scale-95 disabled:opacity-60";
  const green = cn(main, "btn-shine bg-accent-500 text-navy-950 hover:bg-accent-400");
  const glass = cn(main, "bg-white/10 text-white ring-1 ring-inset ring-white/15 hover:bg-white/20");
  const wa = whatsapp ? `${whatsapp}?text=${encodeURIComponent(message)}` : `https://wa.me/?text=${encodeURIComponent(message)}`;

  return (
    <>
      <div className="mt-6 flex flex-wrap gap-2 [&>*]:grow sm:[&>*]:grow-0">
        {canWrite && draft && (asks
          ? <button type="button" disabled={pending} onClick={() => act(() => sendProposalAction(id))} className={green}><ShieldCheck aria-hidden className="h-[1.125rem] w-[1.125rem]" />{pending ? "Enviando…" : "Pedir aprovação"}</button>
          : <button type="button" onClick={() => open("send")} className={green}><Send aria-hidden className="h-[1.125rem] w-[1.125rem]" />Enviar ao cliente</button>)}
        {canApprove && situation === "pending" && <>
          <button type="button" disabled={pending} onClick={() => act(() => reviewProposalAction(id, true, ""))} className={green}><Check aria-hidden className="h-[1.125rem] w-[1.125rem]" />Aprovar desconto</button>
          <button type="button" onClick={() => open("refuse")} className={glass}><X aria-hidden className="h-[1.125rem] w-[1.125rem]" />Recusar</button>
        </>}
        {canWrite && out && <>
          <button type="button" onClick={() => open("accept")} className={green}><Check aria-hidden className="h-[1.125rem] w-[1.125rem]" />Cliente aceitou</button>
          <button type="button" onClick={() => open("reject")} className={glass}><X aria-hidden className="h-[1.125rem] w-[1.125rem]" />Cliente recusou</button>
          <a href={wa} target="_blank" rel="noopener noreferrer" className={glass}><MessageCircle aria-hidden className="h-[1.125rem] w-[1.125rem]" />WhatsApp</a>
        </>}
        {situation === "accepted" && (order
          ? <Link href={`/admin/pedidos/${order.id}`} className={green}><ShoppingCart aria-hidden className="h-[1.125rem] w-[1.125rem]" />Ver pedido {order.number}</Link>
          : canWrite && isCustomer && <button type="button" disabled={pending} onClick={() => act(() => createOrderAction(id))} className={green}><ShoppingCart aria-hidden className="h-[1.125rem] w-[1.125rem]" />{pending ? "Gerando…" : "Gerar pedido"}</button>)}
        {canWrite && (draft || situation === "pending") && <Link href={`/admin/negociacoes/${id}/editar`} className={glass}><Pencil aria-hidden className="h-[1.125rem] w-[1.125rem]" />Editar</Link>}
        {canWrite && (out || situation === "rejected") && <button type="button" disabled={pending} onClick={() => act(() => reviseProposalAction(id))} className={glass}><Copy aria-hidden className="h-[1.125rem] w-[1.125rem]" />Nova versão</button>}
        <button type="button" onClick={() => window.print()} className={glass}><FileDown aria-hidden className="h-[1.125rem] w-[1.125rem]" />PDF</button>
        {canWrite && ((situation === "accepted" && !order) || situation === "rejected") && <button type="button" onClick={() => open("reopen")} className={glass}><RotateCcw aria-hidden className="h-[1.125rem] w-[1.125rem]" />Reabrir</button>}
        {canWrite && (draft || situation === "pending") && <button type="button" onClick={() => open("delete")} className={glass}><Trash2 aria-hidden className="h-[1.125rem] w-[1.125rem]" />Excluir</button>}
      </div>

      {panel === "send" && (
        <Sheet title={`Enviar ${number}`} subtitle={party} onClose={() => setPanel(null)}>
          <div className="space-y-4">
            {error && <Alert tone="error">{error}</Alert>}
            <p className="text-sm text-neutral-700">O WhatsApp abre com o texto pronto. Você confere e envia.{!whatsapp && " Este cliente não tem celular cadastrado: escolha o contato lá."}</p>
            <pre className="max-h-[32dvh] overflow-y-auto whitespace-pre-wrap break-words rounded-2xl bg-neutral-50 p-4 font-sans text-sm text-neutral-900">{message}</pre>
            {/* Um link de verdade: abre na hora, enquanto o sistema registra o envio. */}
            <a href={wa} target="_blank" rel="noopener noreferrer" onClick={() => act(() => sendProposalAction(id))} className={buttonClass("primary", "lg", "w-full")}><MessageCircle aria-hidden className="h-5 w-5" />Abrir WhatsApp</a>
            <div className="grid grid-cols-2 gap-2">
              <Button type="button" variant="outline" onClick={copy}><Copy aria-hidden className="h-4 w-4" />Copiar texto</Button>
              <Button type="button" variant="outline" disabled={pending} onClick={() => act(() => sendProposalAction(id))}>{pending ? "Salvando…" : "Já enviei"}</Button>
            </div>
            <p className="text-xs text-neutral-600">Depois de enviada, a proposta não muda mais. Para mudar, crie uma nova versão.</p>
          </div>
        </Sheet>
      )}
      {panel === "accept" && (
        <Confirm title="O cliente aceitou?" subtitle={party} text={`${situation === "expired" ? "A validade já passou: confirme se os preços ainda valem. " : ""}As outras propostas em aberto desta negociação serão encerradas. ${isCustomer ? "O pedido reserva o estoque; a venda só conta quando você confirmar." : "Para gerar o pedido, este lead precisa virar cliente."}`}
          label={isCustomer ? "Só marcar como aceita" : "Sim, aceitou"} error={error} pending={pending} onClose={() => setPanel(null)} onConfirm={() => act(() => closeProposalAction(id, true, ""))}
          first={isCustomer ? { label: "Aceitou: gerar pedido", run: () => act(() => createOrderAction(id)) } : undefined} />
      )}
      {panel === "reopen" && <Confirm title="Reabrir a proposta?" subtitle={number} text="Use se marcou por engano. Ela volta a aguardar a resposta do cliente." label="Reabrir" error={error} pending={pending} onClose={() => setPanel(null)} onConfirm={() => act(() => reopenProposalAction(id))} />}
      {panel === "delete" && <Confirm danger title="Excluir o rascunho?" subtitle={number} text="Não dá para recuperar depois." label="Excluir rascunho" error={error} pending={pending} onClose={() => setPanel(null)} onConfirm={() => act(() => deleteProposalAction(id))} />}
      {(panel === "reject" || panel === "refuse") && (
        <Sheet title={panel === "reject" ? "Por que o cliente recusou?" : "O que precisa mudar?"} subtitle={party} onClose={() => setPanel(null)}>
          <form noValidate className="space-y-4" onSubmit={(e) => { e.preventDefault(); act(() => (panel === "reject" ? closeProposalAction(id, false, reason) : reviewProposalAction(id, false, reason))); }}>
            {panel === "reject" && (
              <div className="flex flex-wrap gap-2">
                {["Preço", "Prazo de pagamento", "Prazo de entrega", "Comprou de outro", "Não precisa agora"].map((r) => (
                  <button key={r} type="button" aria-pressed={reason === r} onClick={() => setReason(r)} className={cn("rounded-full px-3.5 py-2 text-sm font-medium transition active:scale-95", reason === r ? "bg-accent-500 text-navy-950" : "bg-neutral-100 text-neutral-800 hover:bg-neutral-200")}>{r}</button>
                ))}
              </div>
            )}
            <Field label={panel === "reject" ? "Motivo" : "Recado para quem montou"} htmlFor="reason" error={error || undefined}>
              <textarea id="reason" rows={2} maxLength={300} value={reason} onChange={(e) => setReason(e.target.value)} aria-invalid={Boolean(error)} className={inputClass} />
            </Field>
            <Button size="lg" className="w-full" disabled={pending}>{pending ? "Salvando…" : panel === "reject" ? "Registrar recusa" : "Recusar desconto"}</Button>
          </form>
        </Sheet>
      )}
      <Toast notice={notice} onClose={() => setNotice(null)} />
    </>
  );
}

function Confirm({ title, subtitle, text, label, danger, error, pending, onClose, onConfirm, first }: { title: string; subtitle: string; text: string; label: string; danger?: boolean; error: string; pending: boolean; onClose: () => void; onConfirm: () => void; /** ação principal; a de confirmar vira a segunda opção */ first?: { label: string; run: () => void } }) {
  return (
    <Sheet title={title} subtitle={subtitle} onClose={onClose}>
      <div className="space-y-4">
        {error && <Alert tone="error">{error}</Alert>}
        <p className="text-sm text-neutral-700">{text}</p>
        {first && <Button type="button" size="lg" className="w-full" disabled={pending} onClick={first.run}>{pending ? "Salvando…" : first.label}</Button>}
        <Button type="button" size="lg" variant={danger ? "danger" : first ? "outline" : "primary"} className="w-full" disabled={pending} onClick={onConfirm}>{pending && !first ? "Salvando…" : label}</Button>
      </div>
    </Sheet>
  );
}
