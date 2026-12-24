"use client";

import { useOptimistic, useState, useTransition } from "react";
import { Card, Select } from "@/components/ui";
import { Toast, type Notice } from "@/components/ui/toast";
import type { ActionState } from "@/lib/actions/result";
import { setTierAction } from "../actions";

/** Nível do cliente: define o desconto dele na loja e nas propostas. Salva ao escolher. */
export function TierSelect({ customerId, value, tiers }: { customerId: string; value: string; tiers: { id: string; label: string }[] }) {
  const [notice, setNotice] = useState<Notice | null>(null);
  const [pending, start] = useTransition();
  const [shown, show] = useOptimistic(value);
  return (
    <Card className="p-5">
      <label htmlFor="nivel" className="font-semibold text-navy-950">Nível de preço</label>
      <p className="mb-2.5 mt-0.5 text-sm text-neutral-600">Vale na loja e nas propostas novas.</p>
      <Select id="nivel" value={shown} disabled={pending} onChange={(e) => { const tier = e.target.value; start(async () => {
        show(tier);
        const r = await setTierAction(customerId, tier).catch((): ActionState => ({ error: "Sem conexão. Nada foi alterado." }));
        start(() => setNotice({ key: Date.now(), text: r.error ?? r.message!, error: Boolean(r.error) }));
      }); }}>
        {!value && <option value="">Sem nível</option>}
        {tiers.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
      </Select>
      <Toast notice={notice} onClose={() => setNotice(null)} />
    </Card>
  );
}
