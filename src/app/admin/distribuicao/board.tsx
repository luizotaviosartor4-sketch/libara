"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { ChevronRight, CircleAlert, MapPin, Store } from "lucide-react";
import { Button, buttonClass } from "@/components/ui";
import { Toast, type Notice } from "@/components/ui/toast";
import { formatDate } from "@/lib/utils/format";
import { IssueSheet, offline, StepButton, type Moved, type StepOrder } from "../pedidos/step";

export type BoardOrder = StepOrder & { missing: number; place: string | null; since: string; items: string[] };
const SINCE: Record<string, string> = { delivered: "Entregue em", shipped: "Saiu em" };

/** Pedidos da etapa. O aviso fica aqui fora porque o cartão sai da lista quando o pedido anda. */
export function Board({ stage, orders, canMove }: { stage: string; orders: BoardOrder[]; canMove: boolean }) {
  const [notice, setNotice] = useState<(Notice & { undo?: Moved["undo"] }) | null>(null);
  const [issue, setIssue] = useState<BoardOrder | null>(null);
  const [pending, start] = useTransition();
  const say = (m: Moved) => { setIssue(null); setNotice({ key: Date.now(), ...m }); };
  const fail = (text: string) => setNotice({ key: Date.now(), text, error: true });
  return (
    <>
      {orders.length > 0 && (
        <ul key={stage} className="stagger-list grid grid-cols-1 gap-3 lg:grid-cols-2">
          {orders.map((o) => (
            <li key={o.id} className="flex flex-col rounded-2xl border border-neutral-200/80 bg-white p-4 shadow-card">
              <Link href={`/admin/pedidos/${o.id}`} className="group flex items-start justify-between gap-3">
                <span className="min-w-0"><h2 className="line-clamp-2 break-words font-semibold leading-snug text-navy-950 group-hover:underline">{o.party}</h2><span className="text-xs text-neutral-600">{o.number} · {SINCE[stage] ?? "Venda em"} {formatDate(o.since)}</span></span>
                <ChevronRight aria-hidden className="mt-0.5 h-5 w-5 shrink-0 text-neutral-400 transition group-hover:translate-x-0.5" />
              </Link>
              <ul className="mt-3 space-y-0.5 text-sm text-neutral-900">{o.items.slice(0, 4).map((i) => <li key={i} className="break-words">{i}</li>)}{o.items.length > 4 && <li className="text-neutral-600">e mais {o.items.length - 4} {o.items.length === 5 ? "produto" : "produtos"}</li>}</ul>
              <p className="mt-3 flex items-start gap-2 text-sm text-neutral-600">{o.pickup ? <Store aria-hidden className="mt-0.5 h-4 w-4 shrink-0" /> : <MapPin aria-hidden className="mt-0.5 h-4 w-4 shrink-0" />}{o.place ?? <Link href={`/admin/pedidos/${o.id}`} className="font-medium text-amber-800 underline">Falta o endereço</Link>}</p>
              {(o.carrier || o.tracking) && stage !== "ready" && <p className="mt-1 break-words pl-6 text-sm text-neutral-600">{[o.carrier, o.tracking].filter(Boolean).join(" · ")}</p>}
              {o.issue && <p className="mt-3 flex items-start gap-2 rounded-xl bg-red-50 p-3 text-sm text-red-900"><CircleAlert aria-hidden className="mt-0.5 h-4 w-4 shrink-0" />{o.issue}</p>}
              {o.missing > 0 && <p className="mt-3 text-sm font-medium text-amber-800">Falta estoque de {o.missing} {o.missing === 1 ? "produto" : "produtos"}</p>}
              {canMove && (
                <div className="mt-auto flex gap-2 pt-4">
                  <StepButton order={o} className={buttonClass("primary", "md", "flex-1")} onDone={say} onError={fail} />
                  {!o.issue && <Button type="button" variant="outline" onClick={() => setIssue(o)}>Ocorrência</Button>}
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
      {issue && <IssueSheet order={issue} onClose={() => setIssue(null)} onDone={say} />}
      <Toast notice={notice} onClose={() => setNotice(null)}>
        {notice?.undo && <Button type="button" size="sm" disabled={pending} onClick={() => start(async () => { const r = await notice.undo!().catch(offline); start(() => (r.error ? fail(r.error) : say({ text: r.message! }))); })}>Desfazer</Button>}
      </Toast>
    </>
  );
}
