"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight } from "lucide-react";
import { Alert, Button, buttonClass, Card } from "@/components/ui";
import { Sheet } from "@/components/ui/sheet";
import { SideBadge, SideIcon, SIDES } from "@/components/ui/side";
import { Toast, type Notice } from "@/components/ui/toast";
import { confirmSideAction, switchSideAction, type SwitchResult } from "./side-actions";

type Entity = "lead" | "supplier_lead";
const sideOf = (e: Entity) => (e === "lead" ? "buyer" : "supplier"), otherOf = (e: Entity) => (e === "lead" ? "supplier" : "buyer");
const OFFLINE = { error: "Sem conexão. Nada mudou." };

/** Explica o que muda e confirma. */
function SwitchSheet({ entity, id, name, twin, onClose, onDone }: { entity: Entity; id: string; name: string; twin: string | null; onClose: () => void; onDone: (r: SwitchResult) => void }) {
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  const to = SIDES[otherOf(entity)];
  function confirm() {
    setError("");
    start(async () => {
      const r = await switchSideAction(entity, id).catch((): SwitchResult => OFFLINE);
      start(() => { if (r.error) setError(r.error); else onDone(r); });
    });
  }
  return (
    <Sheet title={twin ? "Juntar os dois cadastros" : `Mudar para ${to.one.toLowerCase()}`} subtitle={name} onClose={onClose}>
      <div className="space-y-4 text-neutral-900">
        <p className="flex items-center justify-center gap-3 rounded-2xl bg-neutral-50 py-4"><SideBadge side={sideOf(entity)} /><ArrowRight aria-hidden className="h-5 w-5 text-neutral-500" /><SideBadge side={otherOf(entity)} /></p>
        {twin && <Alert tone="info">“{twin}” já está em {to.many}. Os dois viram um cadastro só, e o que faltar em um é completado pelo outro.</Alert>}
        <p className="text-sm leading-relaxed text-neutral-700">Contatos, tarefas e observações vão junto. {entity === "lead" ? "Ele sai do funil de vendas; a etapa em que estava, a classificação e o potencial ficam escritos no histórico." : "Ele entra no começo do funil de vendas; a etapa em que estava e o estoque oferecido ficam escritos no histórico."}</p>
        {error && <Alert tone="error">{error}</Alert>}
        <Button type="button" size="lg" disabled={pending} onClick={confirm} className="w-full">{pending ? "Mudando…" : twin ? `Juntar em ${to.many}` : `Mudar para ${to.one.toLowerCase()}`}</Button>
      </div>
    </Sheet>
  );
}

/** Na ficha: diz de que lado está e leva para a ficha nova se mudar. */
export function SwitchSideCard({ entity, id, name, twin }: { entity: Entity; id: string; name: string; twin: string | null }) {
  const router = useRouter(), [open, setOpen] = useState(false), side = sideOf(entity), to = SIDES[otherOf(entity)];
  return (
    <Card className="p-5 text-sm">
      <h2 className="flex items-center gap-2 font-semibold text-navy-950"><SideIcon side={side} />{SIDES[side].one}: {side === "buyer" ? "compra da LIBARA" : "vende para a LIBARA"}</h2>
      <p className="mt-1.5 leading-relaxed text-neutral-600">{twin ? `“${twin}” também está em ${to.many}. Os dois podem virar um cadastro só.` : `Está do lado errado? Mude para ${to.one.toLowerCase()} sem perder o histórico.`}</p>
      <Button type="button" size="sm" variant="outline" className="mt-3" onClick={() => setOpen(true)}>{twin ? "Juntar cadastros" : `Mudar para ${to.one.toLowerCase()}`}</Button>
      {open && <SwitchSheet entity={entity} id={id} name={name} twin={twin} onClose={() => setOpen(false)} onDone={(r) => router.replace(r.href!)} />}
    </Card>
  );
}

export type Suspect = { id: string; name: string; place: string; twin: string | null };

/** Na lista: quem parece estar do lado errado. É um palpite; nada muda sem a pessoa tocar. */
export function SideSuspects({ entity, items }: { entity: Entity; items: Suspect[] }) {
  const [moving, setMoving] = useState<Suspect | null>(null);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [busy, setBusy] = useState("");
  const [, start] = useTransition();
  const to = SIDES[otherOf(entity)], here = SIDES[sideOf(entity)], n = items.length;
  function keep(s: Suspect) {
    setBusy(s.id);
    start(async () => {
      const r = await confirmSideAction(entity, s.id).catch((): SwitchResult => OFFLINE);
      start(() => { setBusy(""); setNotice({ key: Date.now(), text: (r.error ?? r.message)! }); });
    });
  }
  return (
    <>
      {n > 0 && (
        <Card className="overflow-hidden">
          <details className="group">
            <summary className="flex cursor-pointer list-none items-center gap-3 p-4 [&::-webkit-details-marker]:hidden">
              <SideIcon side={otherOf(entity)} className="h-10 w-10 rounded-xl" />
              <span className="min-w-0 flex-1"><span className="block font-semibold leading-snug text-navy-950">{n} {n === 1 ? "pode ser" : "podem ser"} {(n === 1 ? to.one : to.many).toLowerCase()}</span><span className="block text-sm text-neutral-600">Estão em {here.many}. Toque para conferir.</span></span>
              <ArrowRight aria-hidden className="h-5 w-5 shrink-0 text-neutral-500 transition group-open:rotate-90" />
            </summary>
            <ul className="divide-y divide-neutral-100 border-t border-neutral-100">
              {items.map((s) => (
                <li key={s.id} className="p-4 text-sm">
                  <a href={`/admin/${entity === "lead" ? "aquisicao" : "captacao"}/${s.id}`} className="break-words font-medium text-navy-950 hover:underline">{s.name}</a>
                  <p className="break-words text-neutral-600">{s.twin ? `Também está em ${to.many}` : "Pelo nome da empresa"}{s.place && ` · ${s.place}`}</p>
                  <div className="mt-3 grid grid-cols-2 gap-2 sm:flex">
                    <button type="button" aria-label={`${s.twin ? "Juntar" : `Mudar para ${to.one.toLowerCase()}`}: ${s.name}`} onClick={() => setMoving(s)} className={buttonClass("primary", "sm")}>{s.twin ? "Juntar" : `É ${to.one.toLowerCase()}`}</button>
                    <button type="button" aria-label={`Deixar em ${here.many}: ${s.name}`} disabled={busy === s.id} onClick={() => keep(s)} className={buttonClass("outline", "sm")}>{busy === s.id ? "Salvando…" : `É ${here.one.toLowerCase()}`}</button>
                  </div>
                </li>
              ))}
            </ul>
          </details>
        </Card>
      )}
      {moving && <SwitchSheet entity={entity} id={moving.id} name={moving.name} twin={moving.twin} onClose={() => setMoving(null)} onDone={(r) => { setMoving(null); setNotice({ key: Date.now(), text: r.message! }); }} />}
      <Toast notice={notice} onClose={() => setNotice(null)} />
    </>
  );
}
