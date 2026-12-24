"use client";

import { useState, useTransition } from "react";
import { MapPin, Plus, Trash2 } from "lucide-react";
import { AddressSheet } from "@/components/store/address-sheet";
import { Badge, Button, Card } from "@/components/ui";
import { Toast, type Notice } from "@/components/ui/toast";
import type { ActionState } from "@/lib/actions/result";
import { removeAddressAction } from "./actions";

type Item = { id: string; main: boolean; recipient: string; lines: string[] };
export function Addresses({ items, recipient }: { items: Item[]; recipient: string }) {
  const [adding, setAdding] = useState(false);
  const [asking, setAsking] = useState("");
  const [notice, setNotice] = useState<Notice | null>(null);
  const [pending, start] = useTransition();
  const remove = (id: string) => start(async () => {
    const r = await removeAddressAction(id).catch((): ActionState => ({ error: "Sem conexão. Nada foi alterado." }));
    start(() => { setAsking(""); setNotice({ key: Date.now(), text: r.error ?? r.message!, error: Boolean(r.error) }); });
  });
  return (
    <Card className="p-5">
      <div className="flex items-center justify-between gap-3"><h2 className="font-semibold text-navy-950">Endereços de entrega</h2><Button type="button" size="sm" variant="outline" onClick={() => setAdding(true)}><Plus aria-hidden className="h-4 w-4" />Novo</Button></div>
      {items.length ? (
        <ul className="mt-2 divide-y divide-neutral-100">
          {items.map((a) => (
            <li key={a.id} className="animate-enter flex items-start gap-3 py-4 text-sm">
              <span aria-hidden className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-neutral-100 text-neutral-700"><MapPin className="h-[1.125rem] w-[1.125rem]" /></span>
              <div className="min-w-0 flex-1 break-words">
                <p className="flex flex-wrap items-center gap-2 font-medium text-navy-950">{a.recipient}{a.main && <Badge tone="green">Principal</Badge>}</p>
                {a.lines.map((l) => <p key={l} className="text-neutral-700">{l}</p>)}
                {asking === a.id && <div className="animate-enter mt-3 flex gap-2"><Button type="button" size="sm" variant="danger" disabled={pending} onClick={() => remove(a.id)}>{pending ? "Apagando…" : "Apagar"}</Button><Button type="button" size="sm" variant="ghost" onClick={() => setAsking("")}>Manter</Button></div>}
              </div>
              {asking !== a.id && <button type="button" aria-label={`Apagar endereço ${a.lines[0]}`} onClick={() => setAsking(a.id)} className="-m-1 grid h-10 w-10 shrink-0 place-items-center rounded-xl text-neutral-600 hover:bg-neutral-100"><Trash2 aria-hidden className="h-4 w-4" /></button>}
            </li>
          ))}
        </ul>
      ) : <p className="mt-3 text-sm text-neutral-600">Nenhum endereço ainda. Coloque um para receber os pedidos.</p>}
      {adding && <AddressSheet recipient={recipient} onClose={() => setAdding(false)} onSaved={() => { setAdding(false); setNotice({ key: Date.now(), text: "Endereço salvo." }); }} />}
      <Toast notice={notice} onClose={() => setNotice(null)} />
    </Card>
  );
}
