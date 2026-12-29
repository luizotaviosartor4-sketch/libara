"use client";

import { useState, useTransition } from "react";
import { Alert, Button, Card, Field, Input, inputClass, Select } from "@/components/ui";
import { Sheet } from "@/components/ui/sheet";
import { Toast, type Notice } from "@/components/ui/toast";
import { AUDIENCES, CAMPAIGN_CHANNELS, type Audience } from "@/lib/acquisition";
import type { ActionState } from "@/lib/actions/result";
import { saveCampaignAction, saveCaptureSettingsAction, setCampaignActiveAction } from "./actions";

export type CampaignEdit = { id: string; name: string; audience: Audience; channel: string; starts_on: string | null; ends_on: string | null; notes: string | null; active: boolean };
const OFFLINE: ActionState = { error: "Sem conexão. Nada foi salvo." };

function useSave(run: (data: FormData) => Promise<ActionState>, done: () => void) {
  const [state, setState] = useState<ActionState>({});
  const [notice, setNotice] = useState<Notice | null>(null);
  const [pending, start] = useTransition();
  const submit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    start(async () => {
      const r = await run(data).catch(() => OFFLINE);
      start(() => { if (r.ok) { setState({}); setNotice({ key: Date.now(), text: r.message! }); done(); } else setState(r); });
    });
  };
  return { state, setState, notice, setNotice, pending, start, submit };
}

export function CampaignButton({ campaign, audience }: { campaign?: CampaignEdit; audience: Audience }) {
  const [open, setOpen] = useState(false);
  const { state, setState, notice, setNotice, pending, submit } = useSave(saveCampaignAction, () => setOpen(false));
  const err = state.fields ?? {}, c = campaign, id = (k: string) => `${c?.id ?? "new"}-${k}`;
  return (
    <>
      <Button type="button" size={c ? "sm" : "md"} variant={c ? "outline" : "primary"} onClick={() => { setState({}); setOpen(true); }}>{c ? "Editar" : "Nova campanha"}</Button>
      {open && (
        <Sheet title={c ? "Editar campanha" : "Nova campanha"} onClose={() => setOpen(false)}>
          <form onSubmit={submit} noValidate className="space-y-4 text-neutral-900">
            {state.error && <Alert tone="error">{state.error}</Alert>}
            {c && <input type="hidden" name="id" value={c.id} />}
            <Field label="Nome" htmlFor={id("name")} error={err.name} hint={c ? "Os leads e os gastos com o nome antigo acompanham a mudança. O link continua o mesmo." : "Leads com esta mesma origem entram no resultado dela."}><Input id={id("name")} name="name" maxLength={80} defaultValue={c?.name} placeholder="Volta às aulas RS" aria-invalid={Boolean(err.name)} /></Field>
            <div className="grid grid-cols-2 gap-4">
              {c ? <input type="hidden" name="audience" value={c.audience} /> : <Field label="Para atrair" htmlFor={id("audience")} error={err.audience}><Select id={id("audience")} name="audience" defaultValue={audience}>{Object.entries(AUDIENCES).map(([k, a]) => <option key={k} value={k}>{a.label}</option>)}</Select></Field>}
              <Field label="Canal" htmlFor={id("channel")} error={err.channel}><Select id={id("channel")} name="channel" defaultValue={c?.channel ?? "instagram"}>{Object.entries(CAMPAIGN_CHANNELS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</Select></Field>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <Field label="Começa em" htmlFor={id("starts")} error={err.starts_on}><Input id={id("starts")} name="starts_on" type="date" defaultValue={c?.starts_on ?? ""} aria-invalid={Boolean(err.starts_on)} /></Field>
              <Field label="Termina em" htmlFor={id("ends")} error={err.ends_on}><Input id={id("ends")} name="ends_on" type="date" defaultValue={c?.ends_on ?? ""} aria-invalid={Boolean(err.ends_on)} /></Field>
            </div>
            <Field label="Observações" htmlFor={id("notes")} error={err.notes}><textarea id={id("notes")} name="notes" rows={2} maxLength={500} defaultValue={c?.notes ?? ""} className={inputClass} /></Field>
            <Button size="lg" disabled={pending} className="w-full">{pending ? "Salvando…" : c ? "Salvar" : "Criar campanha"}</Button>
          </form>
        </Sheet>
      )}
      <Toast notice={notice} onClose={() => setNotice(null)} />
    </>
  );
}

export function CampaignActions({ campaign, link }: { campaign: CampaignEdit; link: string }) {
  const [notice, setNotice] = useState<Notice | null>(null);
  const [pending, start] = useTransition();
  const say = (text: string, error = false) => setNotice({ key: Date.now(), text, error });
  function toggle() {
    start(async () => {
      const r = await setCampaignActiveAction(campaign.id, !campaign.active).catch(() => OFFLINE);
      start(() => say(r.error ?? r.message!, Boolean(r.error)));
    });
  }
  return (
    <div className="mt-4 flex flex-wrap gap-2 border-t border-neutral-100 pt-4">
      {campaign.active && <Button type="button" size="sm" onClick={() => navigator.clipboard.writeText(link).then(() => say("Link copiado. Quem chegar por ele entra nesta campanha."), () => say(`Copie o link: ${link}`, true))}>Copiar link</Button>}
      <CampaignButton campaign={campaign} audience={campaign.audience} />
      <Button type="button" size="sm" variant="ghost" disabled={pending} onClick={toggle}>{campaign.active ? "Encerrar" : "Reativar"}</Button>
      <Toast notice={notice} onClose={() => setNotice(null)} />
    </div>
  );
}

export function CaptureSettings({ model, days, supplier, buyer, canEdit }: { model: "first" | "last"; days: number; supplier: boolean; buyer: boolean; canEdit: boolean }) {
  const { state, notice, setNotice, pending, submit } = useSave(saveCaptureSettingsAction, () => {});
  const err = state.fields ?? {};
  return (
    <Card className="p-5 sm:p-6">
      <h2 className="font-semibold text-navy-950">Como o resultado é contado</h2>
      {!canEdit ? (
        <ul className="mt-2 space-y-1 text-sm text-neutral-700">
          <li>O crédito vai para a {model === "last" ? "última" : "primeira"} campanha por onde a pessoa passou.</li><li>A venda conta se acontecer até {days} dias depois.</li>
          <li>Formulário de fornecedores {supplier ? "aberto" : "fechado"}, de lojistas {buyer ? "aberto" : "fechado"}.</li>
        </ul>
      ) : (
        <form onSubmit={submit} noValidate className="mt-4 space-y-4">
          {state.error && <Alert tone="error">{state.error}</Alert>}
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Quem leva o crédito" htmlFor="model" error={err.model} hint="Quando a pessoa passou por mais de uma campanha."><Select id="model" name="model" defaultValue={model}><option value="last">A última campanha</option><option value="first">A primeira campanha</option></Select></Field>
            <Field label="Prazo para contar a venda (dias)" htmlFor="window_days" error={err.window_days} hint="Contado da chegada da pessoa."><Input id="window_days" name="window_days" inputMode="numeric" maxLength={3} defaultValue={days} aria-invalid={Boolean(err.window_days)} /></Field>
          </div>
          <fieldset className="space-y-2 text-sm text-neutral-800">
            <legend className="mb-2 font-medium text-neutral-700">Formulários abertos no site</legend>
            <label className="flex items-center gap-3"><input type="checkbox" name="supplier" defaultChecked={supplier} className="h-5 w-5 accent-navy-950" />Vender estoque parado (fornecedores)</label>
            <label className="flex items-center gap-3"><input type="checkbox" name="buyer" defaultChecked={buyer} className="h-5 w-5 accent-navy-950" />Perfil de compra (lojistas)</label>
          </fieldset>
          <Button disabled={pending}>{pending ? "Salvando…" : "Salvar"}</Button>
        </form>
      )}
      <Toast notice={notice} onClose={() => setNotice(null)} />
    </Card>
  );
}
