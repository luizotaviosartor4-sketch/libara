"use client";

import { useActionState, useState } from "react";
import {
  convertMatchAction, deleteEntityAction, moveDealAction, purgeDemoAction, refreshMatchesAction, reviewMatchAction,
  seedDemoAction, setCommissionStatusAction, setTaskStatusAction,
} from "@/app/admin/crm/actions";
import { Alert, Button, Input, Select } from "@/components/ui";
import { DEAL_STAGE, TASK_STATUS } from "@/lib/crm/labels";
import type { FormState } from "@/lib/crm/server";

type Option = { value: string; label: string };

function Feedback({ state }: { state: FormState }) {
  if (state.error) return <p role="alert" className="text-xs font-medium text-red-600">{state.error}</p>;
  if (state.message) return <p role="status" className="text-xs text-emerald-700">{state.message}</p>;
  return null;
}

export function DeleteButton({ entity, id, back, label = "Excluir", what }: { entity: string; id: string; back: string; label?: string; what: string }) {
  return (
    <form action={deleteEntityAction}
      onSubmit={(e) => { if (!confirm(`Excluir ${what}? Esta ação fica registrada no histórico e não pode ser desfeita.`)) e.preventDefault(); }}>
      <input type="hidden" name="entity" value={entity} />
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="back" value={back} />
      <Button type="submit" variant="ghost" size="sm" className="text-red-700 hover:bg-red-50">{label}</Button>
    </form>
  );
}

export function RefreshMatchesForm() {
  const [state, action, pending] = useActionState<FormState, FormData>(refreshMatchesAction, {});
  return (
    <form action={action} className="flex flex-wrap items-center gap-2">
      <label className="flex items-center gap-2 text-sm text-neutral-600">
        Nota mínima
        <Select name="min_score" defaultValue="35" className="h-8 w-20 py-0">
          {[25, 35, 45, 55, 65].map((n) => <option key={n} value={n}>{n}</option>)}
        </Select>
      </label>
      <Button type="submit" size="sm" disabled={pending}>{pending ? "Cruzando..." : "Recalcular oportunidades"}</Button>
      <div className="basis-full"><Feedback state={state} /></div>
    </form>
  );
}

export function MatchReview({ id, status, team, reps }: { id: string; status: string; team: Option[]; reps: Option[] }) {
  const [review, reviewAction, reviewing] = useActionState<FormState, FormData>(reviewMatchAction, {});
  const [conv, convAction, converting] = useActionState<FormState, FormData>(convertMatchAction, {});
  const [mode, setMode] = useState<"none" | "discard" | "convert">("none");

  if (status === "approved" || status === "discarded") {
    return status === "discarded" ? (
      <form action={reviewAction}>
        <input type="hidden" name="id" value={id} />
        <input type="hidden" name="status" value="suggested" />
        <Button type="submit" size="sm" variant="outline" disabled={reviewing}>Reabrir</Button>
        <Feedback state={review} />
      </form>
    ) : null;
  }

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-2">
        {status === "suggested" && (
          <form action={reviewAction}>
            <input type="hidden" name="id" value={id} />
            <input type="hidden" name="status" value="validating" />
            <Button type="submit" size="sm" variant="outline" disabled={reviewing}>Validar com as partes</Button>
          </form>
        )}
        <Button type="button" size="sm" onClick={() => setMode(mode === "convert" ? "none" : "convert")}>Criar negócio</Button>
        <Button type="button" size="sm" variant="ghost" onClick={() => setMode(mode === "discard" ? "none" : "discard")}>Descartar</Button>
      </div>
      {mode === "discard" && (
        <form action={reviewAction} className="flex flex-wrap gap-2">
          <input type="hidden" name="id" value={id} />
          <input type="hidden" name="status" value="discarded" />
          <Input name="reason" required maxLength={300} placeholder="Por que não serve? (obrigatório)" className="h-8 min-w-56 flex-1 py-1" />
          <Button type="submit" size="sm" variant="danger" disabled={reviewing}>Confirmar descarte</Button>
        </form>
      )}
      {mode === "convert" && (
        <form action={convAction} className="grid gap-2 sm:grid-cols-[1fr_1fr_auto]">
          <input type="hidden" name="id" value={id} />
          <Select name="owner_id" defaultValue="" className="h-8 py-0" aria-label="Responsável">
            <option value="">Responsável (opcional)</option>
            {team.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
          </Select>
          <Select name="representative_id" defaultValue="" className="h-8 py-0" aria-label="Representante">
            <option value="">Representante (opcional)</option>
            {reps.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
          </Select>
          <Button type="submit" size="sm" disabled={converting}>{converting ? "Criando..." : "Abrir no pipeline"}</Button>
        </form>
      )}
      <Feedback state={review} />
      <Feedback state={conv} />
    </div>
  );
}

export function MoveDealForm({ id, stage }: { id: string; stage: string }) {
  const [state, action, pending] = useActionState<FormState, FormData>(moveDealAction, {});
  const [next, setNext] = useState(stage);
  return (
    <form action={action} className="space-y-2">
      <input type="hidden" name="id" value={id} />
      <div className="flex gap-2">
        <Select name="stage" value={next} onChange={(e) => setNext(e.target.value)} className="h-8 py-0" aria-label="Mover para etapa">
          {Object.entries(DEAL_STAGE).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </Select>
        <Button type="submit" size="sm" variant="outline" disabled={pending || next === stage}>Mover</Button>
      </div>
      {next === "lost" && next !== stage && (
        <Input name="lost_reason" required maxLength={300} placeholder="Motivo da perda (obrigatório)" className="h-8 py-1" />
      )}
      <Feedback state={state} />
    </form>
  );
}

const NEXT_COMMISSION: Record<string, { status: string; label: string }[]> = {
  pending: [{ status: "approved", label: "Aprovar" }, { status: "cancelled", label: "Cancelar" }],
  approved: [{ status: "paid", label: "Marcar como paga" }, { status: "pending", label: "Voltar a pendente" }],
  paid: [],
  cancelled: [{ status: "pending", label: "Reabrir" }],
};

export function CommissionActions({ id, status }: { id: string; status: string }) {
  const [state, action, pending] = useActionState<FormState, FormData>(setCommissionStatusAction, {});
  const options = NEXT_COMMISSION[status] ?? [];
  if (!options.length) return null;
  return (
    <div>
      <div className="flex flex-wrap gap-1">
        {options.map((o) => (
          <form key={o.status} action={action}>
            <input type="hidden" name="id" value={id} />
            <input type="hidden" name="status" value={o.status} />
            <Button type="submit" size="sm" variant={o.status === "approved" || o.status === "paid" ? "outline" : "ghost"} disabled={pending}>{o.label}</Button>
          </form>
        ))}
      </div>
      <Feedback state={state} />
    </div>
  );
}

export function TaskStatusSelect({ id, status }: { id: string; status: string }) {
  const [state, action, pending] = useActionState<FormState, FormData>(setTaskStatusAction, {});
  return (
    <form action={action}>
      <input type="hidden" name="id" value={id} />
      <Select name="status" defaultValue={status} disabled={pending} className="h-8 w-32 py-0" aria-label="Status da tarefa"
        onChange={(e) => e.currentTarget.form?.requestSubmit()}>
        {Object.entries(TASK_STATUS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
      </Select>
      <Feedback state={state} />
    </form>
  );
}

export function DemoControls({ hasDemo }: { hasDemo: boolean }) {
  const [seed, seedAction, seeding] = useActionState<FormState>(seedDemoAction, {});
  const [purge, purgeAction, purging] = useActionState<FormState>(purgeDemoAction, {});
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        <form action={seedAction}>
          <Button type="submit" variant="outline" disabled={seeding || hasDemo}>{seeding ? "Criando..." : "Criar dados de demonstração"}</Button>
        </form>
        <form action={purgeAction} onSubmit={(e) => { if (!confirm("Apagar todos os registros de demonstração? Os registros reais não são tocados.")) e.preventDefault(); }}>
          <Button type="submit" variant="danger" disabled={purging || !hasDemo}>{purging ? "Apagando..." : "Apagar demonstração"}</Button>
        </form>
      </div>
      {(seed.error || seed.message) && <Alert tone={seed.error ? "error" : "success"}>{seed.error ?? seed.message}</Alert>}
      {(purge.error || purge.message) && <Alert tone={purge.error ? "error" : "success"}>{purge.error ?? purge.message}</Alert>}
    </div>
  );
}
