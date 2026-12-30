"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import { Check, Copy, MessageCircle, PenLine } from "lucide-react";
import { Alert, Button, buttonClass, Field, Input, inputClass, Select } from "@/components/ui";
import { Sheet } from "@/components/ui/sheet";
import { SideBadge } from "@/components/ui/side";
import { answerField, AUDIENCE_OF, fillScript, missingIn, SCRIPT_KINDS, SCRIPT_VARS, waLink, type ContactEntity, type Script } from "@/lib/crm/scripts";
import { addDays, todayBR } from "@/lib/proposals";
import type { ActionState } from "@/lib/actions/result";
import { cn } from "@/lib/utils/format";
import { copyText } from "../ia/answer";
import { addActivityAction } from "../aquisicao/actions";
import { openConversationAction, saveAnswersAction, saveScriptAction, type Conversation as Data } from "./actions";

const TABS = [["main", "Script"], ["question", "Qualificar"], ["library", "Biblioteca"], ["write", "Escrever"]] as const;
type Tab = (typeof TABS)[number][0];
const NEXT = [["", "Não marcar"], ["1", "Amanhã"], ["3", "Daqui a 3 dias"], ["7", "Daqui a 7 dias"], ["15", "Daqui a 15 dias"]] as const;
const OFFLINE: ActionState = { error: "Sem conexão. Nada foi salvo." };

/** Painel do WhatsApp: escolher o texto, qualificar, conferir a mensagem e abrir a conversa. Quem envia é a pessoa. */
export function Conversation({ entity, id, name, onClose }: { entity: ContactEntity; id: string; name: string; onClose: () => void }) {
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState("");
  const [tab, setTab] = useState<Tab>("main");
  const [text, setText] = useState("");
  const [last, setLast] = useState("");
  const [sent, setSent] = useState("");

  useEffect(() => {
    let alive = true;
    openConversationAction(entity, id).then((r) => { if (!alive) return; if ("error" in r) setError(r.error); else setData(r.data); })
      .catch(() => alive && setError("Sem conexão. Feche e tente de novo."));
    return () => { alive = false; };
  }, [entity, id]);

  /** Coloca o texto na mensagem. Se a pessoa já escreveu algo, soma em vez de apagar. */
  function use(body: string, add = false) {
    const next = fillScript(body, data!.vars), keep = text.trim() && (add || text !== last);
    const full = keep ? `${text.trimEnd()}\n\n${next}` : next;
    setText(full); setLast(full); setSent(""); setTab("write");
  }
  const of = (kind: Script["kind"]) => data!.scripts.filter((s) => s.kind === kind);
  return (
    <Sheet title="WhatsApp" subtitle={data ? `${data.name} · ${data.phone}` : name} onClose={onClose}>
      <p className="mb-3"><SideBadge side={AUDIENCE_OF[entity] === "supplier" ? "supplier" : "buyer"}>{entity === "customer" ? "Lojista cliente" : undefined}</SideBadge></p>
      {error ? <Alert tone="error">{error}</Alert> : !data ? (
        <div role="status" className="grid min-h-60 place-items-center text-sm text-neutral-600"><span className="animate-pulse">Abrindo os scripts…</span></div>
      ) : (
        <>
          <div role="tablist" aria-label="Partes da conversa" className="sticky top-0 z-10 -mx-1 grid grid-cols-4 gap-0.5 rounded-2xl bg-neutral-100 p-1">
            {TABS.map(([k, label]) => (
              <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => setTab(k)}
                className={cn("relative h-10 rounded-xl text-xs font-medium transition active:scale-95 sm:text-sm", tab === k ? "bg-navy-950 text-white shadow-sm" : "text-neutral-700 hover:text-navy-950")}>
                {label}{k === "write" && text.trim() && tab !== k && <span aria-label="tem mensagem" className="absolute right-1.5 top-1.5 h-2 w-2 rounded-[22%] bg-accent-500" />}
              </button>
            ))}
          </div>
          <div className="mt-4 min-h-72">
            {tab === "main" && <Main items={of("main")} data={data} onUse={use} />}
            {/* Fica montada para não perder as respostas ao trocar de aba. */}
            <div hidden={tab !== "question"}><Questions entity={entity} id={id} items={of("question")} data={data} onAsk={(b) => use(b, true)} /></div>
            {tab === "library" && <Library items={of("library")} data={data} onUse={use} />}
            {tab === "write" && <Write entity={entity} id={id} data={data} text={text} setText={setText} sent={sent} setSent={setSent} onDone={onClose} />}
          </div>
        </>
      )}
    </Sheet>
  );
}

const Hint = ({ children }: { children: React.ReactNode }) => <p className="mb-3 text-sm text-neutral-600">{children}</p>;
const Empty = ({ children }: { children: React.ReactNode }) => <p className="rounded-2xl bg-neutral-50 px-4 py-8 text-center text-sm text-neutral-600">{children}</p>;
/** Balão com o texto como vai para a pessoa. */
const Bubble = ({ children }: { children: React.ReactNode }) => <p className="whitespace-pre-line break-words rounded-2xl rounded-tl-md bg-accent-50 px-3.5 py-2.5 text-sm leading-relaxed text-navy-950">{children}</p>;

function Main({ items, data, onUse }: { items: Script[]; data: Data; onUse: (body: string) => void }) {
  if (!items.length) return <Empty>O script ainda não foi escrito. A liderança comercial cria em WhatsApp → Nossos scripts.</Empty>;
  return (
    <>
      <Hint>{data.first ? "Ainda não houve contato: comece pela etapa 1." : SCRIPT_KINDS.main.hint}</Hint>
      <ol className="space-y-4">
        {items.map((s, i) => (
          <li key={s.id} className="flex gap-3">
            <span aria-hidden className={cn("mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-lg text-xs font-semibold tabular-nums", data.first && i === 0 ? "bg-accent-500 text-navy-950" : "bg-navy-950 text-white")}>{i + 1}</span>
            <div className="min-w-0 flex-1">
              <div className="mb-1.5 flex items-center justify-between gap-2"><h3 className="min-w-0 break-words font-semibold text-navy-950">{s.title}</h3><Button type="button" size="sm" variant="outline" aria-label={`Usar ${s.title}`} onClick={() => onUse(s.body)}>Usar</Button></div>
              <Bubble>{fillScript(s.body, data.vars)}</Bubble>
            </div>
          </li>
        ))}
      </ol>
    </>
  );
}

function Library({ items, data, onUse }: { items: Script[]; data: Data; onUse: (body: string) => void }) {
  const [q, setQ] = useState("");
  const plain = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  const shown = items.filter((s) => plain(`${s.title} ${s.body}`).includes(plain(q.trim())));
  if (!items.length) return <Empty>A biblioteca está vazia. Escreva uma mensagem e toque em “Guardar na biblioteca”.</Empty>;
  return (
    <>
      <Input type="search" aria-label="Buscar na biblioteca" placeholder="Buscar: caro, resposta, ligação…" value={q} onChange={(e) => setQ(e.target.value)} />
      <ul className="mt-4 space-y-4">
        {shown.map((s) => (
          <li key={s.id}>
            <div className="mb-1.5 flex items-center justify-between gap-2"><h3 className="min-w-0 break-words font-semibold text-navy-950">{s.title}</h3><Button type="button" size="sm" variant="outline" aria-label={`Usar ${s.title}`} onClick={() => onUse(s.body)}>Usar</Button></div>
            <Bubble>{fillScript(s.body, data.vars)}</Bubble>
          </li>
        ))}
        {!shown.length && <li><Empty>Nada com “{q}”.</Empty></li>}
      </ul>
    </>
  );
}

function Questions({ entity, id, items, data, onAsk }: { entity: ContactEntity; id: string; items: Script[]; data: Data; onAsk: (body: string) => void }) {
  const audience = AUDIENCE_OF[entity];
  const [saved, setSaved] = useState<Record<string, string>>(() => Object.fromEntries(items.map((s) => [s.id, s.field ? data.answers[s.field] ?? "" : ""])));
  const [values, setValues] = useState(saved);
  const [state, setState] = useState<ActionState>({});
  const [pending, start] = useTransition();
  if (!items.length) return <Empty>Nenhuma pergunta cadastrada. A liderança comercial cria em WhatsApp → Nossos scripts.</Empty>;
  const changed = items.filter((s) => (values[s.id] ?? "").trim() !== (saved[s.id] ?? "")), kept = items.filter((s) => s.field), known = kept.filter((s) => saved[s.id]).length;
  function save() {
    start(async () => {
      const r = await saveAnswersAction(entity, id, Object.fromEntries(changed.map((s) => [s.id, values[s.id]!]))).catch(() => OFFLINE);
      // A anotação já foi para o histórico: o campo volta vazio para não ser gravada duas vezes.
      start(() => { setState(r); if (r.ok) { const next = Object.fromEntries(items.map((s) => [s.id, s.field ? values[s.id]!.trim() : ""])); setSaved(next); setValues(next); } });
    });
  }
  return (
    <>
      {data.canSave && kept.length > 0 ? (
        <div className="mb-4">
          <p className="flex justify-between text-sm text-neutral-600"><span>Já sabemos</span><span className="tabular-nums"><strong className="font-semibold text-navy-950">{known}</strong> de {kept.length}</span></p>
          <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-neutral-100"><div className="h-full rounded-full bg-accent-500 transition-[width] duration-500" style={{ width: `${(known / kept.length) * 100}%` }} /></div>
        </div>
      ) : <Hint>{SCRIPT_KINDS.question.hint.split(".")[0]}.</Hint>}
      <ul className="space-y-5">
        {items.map((s) => {
          const f = answerField(audience, s.field), input = `answer-${s.id}`, set = (v: string) => { setState({}); setValues((x) => ({ ...x, [s.id]: v })); }, err = state.fields?.[s.id];
          return (
            <li key={s.id}>
              <div className="mb-2 flex items-start justify-between gap-3">
                <p className="min-w-0 break-words text-sm font-medium text-navy-950">{saved[s.id] && <Check aria-label="Respondida" className="mr-1 inline h-4 w-4 text-accent-700" />}{fillScript(s.body, data.vars)}</p>
                <Button type="button" size="sm" variant="outline" aria-label={`Perguntar: ${s.title}`} onClick={() => onAsk(s.body)}>Perguntar</Button>
              </div>
              {data.canSave && (
                <Field label={f?.label ?? "Resposta"} htmlFor={input} error={err} hint={f ? undefined : "Vai para o histórico."}>
                  {f?.input === "select" ? (
                    <Select id={input} value={values[s.id]} disabled={pending} onChange={(e) => set(e.target.value)}><option value="">Não informado</option>{Object.entries(f.options!).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</Select>
                  ) : <Input id={input} value={values[s.id]} disabled={pending} maxLength={500} placeholder={f?.placeholder} inputMode={f?.input === "money" ? "decimal" : f?.input === "number" ? "numeric" : undefined} autoComplete="off" aria-invalid={Boolean(err)} onChange={(e) => set(e.target.value)} />}
                </Field>
              )}
            </li>
          );
        })}
      </ul>
      {data.canSave && (
        <div className="mt-5 space-y-3">
          {state.error && <Alert tone="error">{state.error}</Alert>}
          {state.ok && <Alert tone="success">{state.message}</Alert>}
          <Button type="button" size="lg" className="w-full" disabled={pending || !changed.length} onClick={save}>{pending ? "Guardando…" : "Guardar respostas"}</Button>
        </div>
      )}
    </>
  );
}

function Write({ entity, id, data, text, setText, sent, setSent, onDone }: { entity: ContactEntity; id: string; data: Data; text: string; setText: (t: string) => void; sent: string; setSent: (t: string) => void; onDone: () => void }) {
  const [copied, setCopied] = useState(false);
  const [saving, setSaving] = useState(false);
  const [state, setState] = useState<ActionState>({});
  const [next, setNext] = useState("");
  const [pending, start] = useTransition();
  const body = useMemo(() => fillScript(text, data.vars).trim(), [text, data.vars]);
  // Mostra o trecho como a pessoa o vê na caixa: [nome] ou {nome}.
  const missing = missingIn(body).map((m) => (text.includes(m) ? m : `{${m.slice(1, -1)}}`)), ready = body.length > 0 && !missing.length;

  function log() {
    const form = new FormData();
    form.set(entity === "lead" ? "lead_id" : entity === "customer" ? "customer_id" : "supplier_lead_id", id);
    form.set("type", "whatsapp"); form.set("description", sent.slice(0, 2000));
    form.set("next_action_at", next ? `${addDays(todayBR(), Number(next))}T09:00` : "");
    start(async () => {
      const r = await addActivityAction({}, form).catch(() => OFFLINE);
      start(() => { if (r.ok) onDone(); else setState({ error: r.error ?? Object.values(r.fields ?? {})[0] ?? "Não foi possível registrar." }); });
    });
  }
  function keep(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    form.set("kind", "library"); form.set("body", text);
    start(async () => {
      const r = await saveScriptAction(form).catch(() => OFFLINE);
      start(() => { setState(r); if (r.ok) setSaving(false); });
    });
  }
  return (
    <div className="space-y-4">
      <Field label="Mensagem" htmlFor="wa-text">
        <textarea id="wa-text" rows={8} maxLength={1500} value={text} onChange={(e) => { setText(e.target.value); setState({}); }} placeholder="Escreva aqui ou escolha um texto nas outras abas." className={inputClass} />
      </Field>
      {missing.length > 0 && <Alert tone="warning">Troque {missing.join(", ")} antes de enviar: esse dado não está no cadastro.</Alert>}
      {state.error && <Alert tone="error">{state.error}</Alert>}
      {state.ok && <Alert tone="success">{state.message}</Alert>}
      <div className="flex gap-2">
        {ready ? <a href={waLink(data.url, body)} target="_blank" rel="noopener noreferrer" onClick={() => { setSent(body); setState({}); }} className={buttonClass("primary", "lg", "flex-1")}><MessageCircle aria-hidden className="h-5 w-5" />Abrir no WhatsApp</a>
          : <Button type="button" size="lg" className="flex-1" disabled><MessageCircle aria-hidden className="h-5 w-5" />Abrir no WhatsApp</Button>}
        <Button type="button" size="lg" variant="outline" disabled={!ready} aria-label={copied ? "Mensagem copiada" : "Copiar mensagem"} onClick={async () => { if (await copyText(body)) { setCopied(true); setTimeout(() => setCopied(false), 2000); } }}>{copied ? <Check aria-hidden className="h-5 w-5 animate-pop" /> : <Copy aria-hidden className="h-5 w-5" />}</Button>
      </div>
      <p className="text-xs text-neutral-600">O WhatsApp abre com o texto pronto. Quem envia é você.</p>
      {sent && data.canSave && (
        <section className="animate-enter space-y-3 rounded-2xl border border-accent-600/40 bg-accent-50 p-4">
          <h3 className="font-semibold text-navy-950">Você enviou a mensagem?</h3>
          {data.schedule && <Field label="Falar de novo" htmlFor="wa-next"><Select id="wa-next" value={next} onChange={(e) => setNext(e.target.value)}>{NEXT.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</Select></Field>}
          <div className="flex gap-2"><Button type="button" className="flex-1" disabled={pending} onClick={log}>{pending ? "Registrando…" : "Sim, registrar"}</Button><Button type="button" variant="outline" disabled={pending} onClick={() => setSent("")}>Não enviei</Button></div>
        </section>
      )}
      {data.canCreate && text.trim().length > 1 && !sent && (saving ? (
        <form onSubmit={keep} noValidate className="animate-enter space-y-3 rounded-2xl bg-neutral-50 p-4">
          <Field label="Título na biblioteca" htmlFor="wa-title" error={state.fields?.title ?? state.fields?.body} hint={`Dica: troque o nome da pessoa por {${SCRIPT_VARS[0]!.id}} para servir para todos.`}><Input id="wa-title" name="title" maxLength={80} placeholder="Convite para a feira" /></Field>
          <input type="hidden" name="audience" value={AUDIENCE_OF[entity]} />
          <div className="flex gap-2"><Button className="flex-1" disabled={pending}>{pending ? "Guardando…" : "Guardar"}</Button><Button type="button" variant="ghost" onClick={() => setSaving(false)}>Cancelar</Button></div>
        </form>
      ) : <Button type="button" variant="ghost" size="sm" onClick={() => { setState({}); setSaving(true); }}><PenLine aria-hidden className="h-4 w-4" />Guardar na biblioteca</Button>)}
    </div>
  );
}
