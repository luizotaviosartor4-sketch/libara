"use client";

import { useEffect, useState, useTransition } from "react";
import { Alert, Button, Field, Input, inputClass, Select } from "@/components/ui";
import { Sheet } from "@/components/ui/sheet";
import { Toast, type Notice } from "@/components/ui/toast";
import type { ActionState } from "@/lib/actions/result";
import { ANSWER_FIELDS, SCRIPT_AUDIENCES, SCRIPT_KINDS, SCRIPT_VARS, type Script, type ScriptAudience, type ScriptKind } from "@/lib/crm/scripts";
import { copyText } from "../ia/answer";
import { saveScriptAction, setScriptActiveAction } from "./actions";

const OFFLINE: ActionState = { error: "Sem conexão. Nada foi salvo." };
const EVENT = "libara:scripts";
const say = (text: string, error = false) => window.dispatchEvent(new CustomEvent<Notice>(EVENT, { detail: { key: Date.now(), text, error } }));
/** Avisos da tela de scripts. Fica fora das listas: o item salvo ou arquivado muda de lugar e levaria o aviso junto. */
export function ScriptNotices() {
  const [notice, setNotice] = useState<Notice | null>(null);
  useEffect(() => {
    const show = (e: Event) => setNotice((e as CustomEvent<Notice>).detail);
    window.addEventListener(EVENT, show);
    return () => window.removeEventListener(EVENT, show);
  }, []);
  return <Toast notice={notice} onClose={() => setNotice(null)} />;
}
const NEW: Record<ScriptKind, string> = { main: "Nova etapa", question: "Nova pergunta", library: "Nova mensagem" };

/** Criar ou editar um texto. */
export function ScriptButton({ script, kind, audience, position, taken }: { script?: Script; kind: ScriptKind; audience: ScriptAudience; position: number; /** campos que já têm pergunta */ taken: string[] }) {
  const [open, setOpen] = useState(false);
  const [state, setState] = useState<ActionState>({});
  const [body, setBody] = useState(script?.body ?? "");
  const [pending, start] = useTransition();
  const err = state.fields ?? {}, s = script, id = (k: string) => `${s?.id ?? `new-${kind}`}-${k}`;
  const fields = kind === "question" && audience !== "customer" ? Object.entries(ANSWER_FIELDS[audience]).filter(([k]) => k === s?.field || !taken.includes(k)) : [];
  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    start(async () => {
      const r = await saveScriptAction(data).catch(() => OFFLINE);
      start(() => { if (r.ok) { setOpen(false); say(r.message!); } else setState(r); });
    });
  }
  return (
    <>
      <Button type="button" size="sm" variant="outline" aria-label={s ? `Editar ${s.title}` : undefined} onClick={() => { setState({}); setBody(s?.body ?? ""); setOpen(true); }}>{s ? "Editar" : NEW[kind]}</Button>
      {open && (
        <Sheet title={s ? `Editar ${SCRIPT_KINDS[kind].one}` : NEW[kind]} subtitle={SCRIPT_KINDS[kind].hint} onClose={() => setOpen(false)}>
          <form onSubmit={submit} noValidate className="space-y-4 text-neutral-900">
            {state.error && <Alert tone="error">{state.error}</Alert>}
            {s && <input type="hidden" name="id" value={s.id} />}<input type="hidden" name="kind" value={kind} />
            <Field label="Título" htmlFor={id("title")} error={err.title}><Input id={id("title")} name="title" maxLength={80} defaultValue={s?.title} aria-invalid={Boolean(err.title)} /></Field>
            {kind === "library" ? <Field label="Para quem" htmlFor={id("audience")} error={err.audience}><Select id={id("audience")} name="audience" defaultValue={s ? s.audience ?? "" : audience}><option value="">Todos</option>{Object.entries(SCRIPT_AUDIENCES).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</Select></Field>
              : <input type="hidden" name="audience" value={s?.audience ?? audience} />}
            <Field label={kind === "question" ? "Pergunta" : "Mensagem"} htmlFor={id("body")} error={err.body}>
              <textarea id={id("body")} name="body" rows={kind === "question" ? 3 : 7} maxLength={1500} value={body} onChange={(e) => setBody(e.target.value)} className={inputClass} aria-invalid={Boolean(err.body)} />
            </Field>
            <div>
              <p className="text-xs text-neutral-600">O sistema preenche sozinho. Toque para colocar no fim do texto:</p>
              <div className="mt-2 flex flex-wrap gap-2">{SCRIPT_VARS.map((v) => <button key={v.id} type="button" onClick={() => setBody((b) => `${b}${b && !/\s$/.test(b) ? " " : ""}{${v.id}}`)} className="h-9 rounded-full border border-neutral-300 bg-white px-3 text-xs font-medium text-neutral-800 transition active:scale-95">{v.label}</button>)}</div>
            </div>
            {fields.length > 0 && <Field label="Guardar a resposta em" htmlFor={id("field")} error={err.field}><Select id={id("field")} name="field" defaultValue={s?.field ?? ""}><option value="">Histórico (anotação)</option>{fields.map(([k, f]) => <option key={k} value={k}>{f.label}</option>)}</Select></Field>}
            <Field label="Ordem na lista" htmlFor={id("position")} error={err.position}><Input id={id("position")} name="position" inputMode="numeric" maxLength={3} defaultValue={s?.position ?? position} aria-invalid={Boolean(err.position)} /></Field>
            <Button size="lg" disabled={pending} className="w-full">{pending ? "Salvando…" : "Salvar"}</Button>
          </form>
        </Sheet>
      )}
    </>
  );
}

export function CopyButton({ text, title }: { text: string; title: string }) {
  const [copied, setCopied] = useState(false);
  return <Button type="button" size="sm" variant="ghost" aria-label={`Copiar ${title}`} onClick={async () => { if (await copyText(text)) { setCopied(true); setTimeout(() => setCopied(false), 2000); } }}><span aria-live="polite">{copied ? "Copiado" : "Copiar"}</span></Button>;
}

export function ArchiveButton({ id, title, active }: { id: string; title: string; active: boolean }) {
  const [pending, start] = useTransition();
  const run = () => start(async () => {
    const r = await setScriptActiveAction(id, !active).catch(() => OFFLINE);
    say(r.error ?? r.message!, Boolean(r.error));
  });
  return <Button type="button" size="sm" variant="ghost" disabled={pending} aria-label={`${active ? "Arquivar" : "Voltar a usar"} ${title}`} onClick={run}>{active ? "Arquivar" : "Voltar a usar"}</Button>;
}
