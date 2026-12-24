"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { ArrowUp, History, MessageSquarePlus, RotateCcw, Trash2 } from "lucide-react";
import { Button, Card } from "@/components/ui";
import { Sheet } from "@/components/ui/sheet";
import { Toast, type Notice } from "@/components/ui/toast";
import { draft, type AiEvent, type Turn } from "@/lib/ai/text";
import { cn, formatDateTime } from "@/lib/utils/format";
import { forgetConversationAction, listConversationsAction, type Conversation } from "./actions";
import { AnswerText, Sources } from "./answer";
import { MindScene } from "./mind-scene";

type Live = Turn & { step?: string };
type Props = { conversation: string | null; turns: Turn[]; left: number; limit: number; suggestions: string[] };
const MAX = 1000;

export function Chat({ conversation: initialId, turns: initial, left: initialLeft, limit, suggestions }: Props) {
  const router = useRouter();
  const [turns, setTurns] = useState<Live[]>(initial);
  const [conversation, setConversation] = useState(initialId);
  const [left, setLeft] = useState(initialLeft);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [sheet, setSheet] = useState(false);
  const box = useRef<HTMLTextAreaElement>(null), end = useRef<HTMLDivElement>(null), follow = useRef(true), sending = useRef(false);
  const say = (t: string, error = true) => setNotice({ key: Date.now(), text: t, error });

  // Pergunta aberta em outra tela ou antes de sair: confere até a resposta chegar.
  const waiting = !busy && turns.at(-1)?.status === "running";
  useEffect(() => {
    if (!waiting) return;
    const t = setInterval(() => router.refresh(), 3000);
    return () => clearInterval(t);
  }, [waiting, router]);
  useEffect(() => { if (!sending.current) { setTurns(initial); setConversation(initialId); setLeft(initialLeft); } }, [initial, initialId, initialLeft]);
  // Voltar pelo navegador pode trazer a tela de antes da pergunta: busca a conversa do endereço.
  const first = useRef(initialId);
  useEffect(() => { const id = new URLSearchParams(window.location.search).get("conversa"); if (id && id !== first.current) router.refresh(); }, [router]);

  // Acompanha o texto, a menos que a pessoa tenha subido para reler.
  useEffect(() => {
    const onScroll = () => { follow.current = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 160; };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);
  const wasBusy = useRef(false);
  useEffect(() => {
    if ((busy || wasBusy.current) && follow.current) end.current?.scrollIntoView({ block: "end" });
    wasBusy.current = busy;
  }, [turns, busy]);
  const opened = useRef(false);
  useEffect(() => { if (!opened.current && initial.length) end.current?.scrollIntoView({ block: "end" }); opened.current = true; }, [initial]);

  const update = useCallback((change: (t: Live) => Partial<Live>) => setTurns((all) => all.map((t, i) => (i === all.length - 1 ? { ...t, ...change(t) } : t))), []);

  async function ask(raw: string) {
    const question = raw.trim();
    if (sending.current || question.length < 2) return;
    sending.current = true; follow.current = true;
    setBusy(true); setNotice(null); setText("");
    setTurns((t) => [...t, { id: "novo", question, answer: null, sources: [], status: "running", asked_at: new Date().toISOString(), step: "Entendendo a pergunta" }]);
    const undo = (message: string) => { setTurns((t) => t.slice(0, -1)); setText(question); say(message); };
    let started = false, finished = false;
    const handle = (e: AiEvent) => {
      if (e.t === "start") {
        started = true; setConversation(e.conversation); setLeft(e.left); update(() => ({ id: e.id }));
        window.history.replaceState(null, "", `/admin/ia?conversa=${e.conversation}`);
      } else if (e.t === "step") update(() => ({ step: e.v }));
      else if (e.t === "text") update((t) => ({ answer: (t.answer ?? "") + e.v }));
      else if (e.t === "clear") update(() => ({ answer: null }));
      else { finished = true; if (e.status === "failed") setLeft((n) => n + 1); update(() => ({ answer: e.answer, sources: e.sources, status: e.status, step: undefined })); }
    };
    try {
      const res = await fetch("/api/ia", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ question, conversation }) });
      if (!res.ok || !res.body) { undo(((await res.json().catch(() => null)) as { error?: string } | null)?.error ?? "Não foi possível perguntar agora. Tente de novo."); return; }
      const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
      let rest = "";
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        const lines = (rest + value).split("\n");
        rest = lines.pop()!;
        for (const line of lines) if (line) handle(JSON.parse(line) as AiEvent);
      }
    } catch {
      if (!started) undo("Sem conexão. Confira a internet e tente de novo.");
    } finally {
      sending.current = false; setBusy(false);
      // Caiu no meio: o servidor termina sozinho e a tela busca a resposta pronta.
      if (started && !finished) { update(() => ({ answer: null, step: "Buscando a resposta" })); router.refresh(); }
    }
  }

  function fresh() { setTurns([]); setConversation(null); window.history.replaceState(null, "", "/admin/ia"); box.current?.focus(); }
  const blocked = busy || waiting;

  return (
    <div className="flex min-h-[calc(100dvh-20rem)] flex-col">
      <div className="mb-4 flex items-center gap-2">
        <Button type="button" variant="outline" size="sm" onClick={() => setSheet(true)}><History aria-hidden className="h-4 w-4" />Conversas</Button>
        {turns.length > 0 && <Button type="button" variant="outline" size="sm" disabled={busy} onClick={fresh}><MessageSquarePlus aria-hidden className="h-4 w-4" />Nova conversa</Button>}
      </div>

      {!turns.length ? (
        <div className="animate-enter flex-1">
          <MindScene className="mx-auto w-56" />
          <h2 className="mt-3 text-center text-lg font-semibold text-navy-950">O que você quer saber?</h2>
          <ul className="stagger-list mx-auto mt-5 grid max-w-2xl grid-cols-1 gap-2.5 sm:grid-cols-2">
            {suggestions.map((s) => (
              <li key={s}><button type="button" disabled={left < 1} onClick={() => ask(s)} className="group flex min-h-14 w-full items-center gap-3 rounded-2xl border border-neutral-200 bg-white px-4 py-3 text-left text-sm font-medium text-navy-950 shadow-card transition duration-200 hover:-translate-y-0.5 hover:border-accent-600 active:scale-[0.98] disabled:opacity-60">
                <span aria-hidden className="h-2.5 w-2.5 shrink-0 rounded-[3px] bg-accent-500 transition duration-300 group-hover:rotate-90 group-hover:scale-125" />{s}</button></li>
            ))}
          </ul>
        </div>
      ) : (
        <ol className="flex-1 space-y-6">
          {turns.map((t, i) => (
            <li key={i} className="space-y-3">
              <p className="animate-enter ml-auto w-fit max-w-[85%] whitespace-pre-wrap break-words rounded-3xl rounded-br-lg bg-navy-950 px-4 py-2.5 text-[0.9375rem] text-white"><span className="sr-only">Você perguntou: </span>{t.question}</p>
              <Card className="animate-enter p-4 sm:p-5">
                {t.answer && <AnswerText text={t.status === "running" ? draft(t.answer) : t.answer} />}
                {t.status === "running" && <Thinking step={t.step ?? "Buscando a resposta"} writing={Boolean(t.answer)} />}
                {(t.status === "done") && <div className="animate-enter mt-4 border-t border-neutral-100 pt-4"><Sources sources={t.sources} /></div>}
                {t.status === "failed" && i === turns.length - 1 && !busy && <Button type="button" variant="outline" size="sm" className="mt-4" disabled={left < 1} onClick={() => { setTurns((all) => all.slice(0, -1)); void ask(t.question); }}><RotateCcw aria-hidden className="h-4 w-4" />Tentar de novo</Button>}
              </Card>
            </li>
          ))}
        </ol>
      )}

      <form onSubmit={(e) => { e.preventDefault(); void ask(text); }} className="sticky bottom-[calc(5.75rem+env(safe-area-inset-bottom))] z-10 mt-6 lg:bottom-3">
        <div className="flex items-end gap-2 rounded-3xl border border-neutral-200 bg-white p-2 shadow-xl transition focus-within:border-accent-600 focus-within:ring-2 focus-within:ring-accent-200">
          <textarea ref={box} rows={1} value={text} maxLength={MAX} disabled={left < 1 && !busy} aria-label="Sua pergunta" enterKeyHint="send"
            placeholder={left < 1 && !busy ? "As perguntas de hoje acabaram" : "Escreva sua pergunta"}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); if (!blocked) void ask(text); } }}
            className="max-h-40 min-h-11 min-w-0 flex-1 resize-none bg-transparent px-3 py-2.5 text-base text-navy-950 outline-none [field-sizing:content] placeholder:text-neutral-500" />
          <button type="submit" aria-label="Perguntar" disabled={blocked || text.trim().length < 2 || left < 1} className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-accent-500 text-navy-950 transition duration-200 active:scale-90 disabled:bg-neutral-100 disabled:text-neutral-500"><ArrowUp aria-hidden className="h-5 w-5" /></button>
        </div>
        <p className="mt-1.5 rounded-lg bg-neutral-50/90 px-2 text-center text-xs text-neutral-600">{left < 1 ? "Amanhã você pode perguntar de novo." : `${left === 1 ? "Resta 1 pergunta" : `Restam ${left} perguntas`} hoje, de ${limit}.`} A IA pode errar.</p>
      </form>
      <div ref={end} className="h-px scroll-mb-28 lg:scroll-mb-8" />
      <p role="status" className="sr-only">{busy ? "Respondendo" : turns.at(-1)?.status === "done" ? "Resposta pronta" : ""}</p>
      {sheet && <Conversations current={conversation} busy={busy} onClose={() => setSheet(false)} onOpen={(id) => { setSheet(false); if (id !== conversation) router.push(`/admin/ia?conversa=${id}`); }} onForgot={(id, m) => { say(m, false); if (id === conversation) { setSheet(false); fresh(); } }} />}
      <Toast notice={notice} onClose={() => setNotice(null)} />
    </div>
  );
}

function Thinking({ step, writing }: { step: string; writing: boolean }) {
  return (
    <div className={cn("flex items-center gap-3", writing && "mt-3")}>
      <span aria-hidden className="flex items-end gap-1 pt-2">{[0, 1, 2].map((i) => <span key={i} className="animate-dot-jump h-2.5 w-2.5 rounded-[3px] bg-accent-600" style={{ animationDelay: `${i * 0.16}s` }} />)}</span>
      {!writing && <span key={step} className="animate-enter text-sm text-neutral-600">{step}…</span>}
    </div>
  );
}

function Conversations({ current, busy, onClose, onOpen, onForgot }: { current: string | null; busy: boolean; onClose: () => void; onOpen: (id: string) => void; onForgot: (id: string, message: string) => void }) {
  const [list, setList] = useState<Conversation[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [asking, setAsking] = useState<string | null>(null);
  const [pending, start] = useTransition();
  useEffect(() => { listConversationsAction().then((r) => { setError(r.error ?? null); setList(r.list ?? []); }, () => { setError("Sem conexão. Feche e tente de novo."); setList([]); }); }, []);
  const forget = (id: string) => start(async () => {
    const r = await forgetConversationAction(id).catch(() => ({ error: "Sem conexão. Tente de novo.", message: undefined }));
    if (r.error) return setError(r.error);
    setList((l) => l?.filter((c) => c.id !== id) ?? null); setAsking(null); onForgot(id, r.message ?? "Conversa apagada.");
  });
  return (
    <Sheet title="Conversas" subtitle="Só você vê as suas conversas." onClose={onClose}>
      {error && <p role="alert" className="mb-3 rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
      {!list ? <p className="py-6 text-center text-sm text-neutral-600">Carregando…</p> : !list.length ? !error && <p className="py-6 text-center text-sm text-neutral-600">Nenhuma conversa ainda.</p> : (
        <ul className="stagger-list max-h-[60dvh] space-y-2 overflow-y-auto">
          {list.map((c) => (
            <li key={c.id} className={cn("rounded-2xl border p-1", c.id === current ? "border-accent-600 bg-accent-50" : "border-neutral-200")}>
              <div className="flex items-center">
                <button type="button" disabled={busy} onClick={() => onOpen(c.id)} className="min-w-0 flex-1 rounded-xl px-3 py-2 text-left disabled:opacity-60">
                  <span className="line-clamp-2 break-words text-sm font-medium text-navy-950">{c.title}</span>
                  <span className="text-xs text-neutral-600">{formatDateTime(c.at)} · {c.questions === 1 ? "1 pergunta" : `${c.questions} perguntas`}</span>
                </button>
                <button type="button" disabled={busy} aria-label={`Apagar conversa: ${c.title}`} onClick={() => setAsking(asking === c.id ? null : c.id)} className="grid h-11 w-11 shrink-0 place-items-center rounded-xl text-neutral-600 hover:bg-neutral-100 disabled:opacity-60"><Trash2 aria-hidden className="h-4 w-4" /></button>
              </div>
              {asking === c.id && (
                <div className="animate-enter flex flex-wrap items-center gap-2 px-3 pb-2.5 pt-1">
                  <p className="w-full text-sm text-neutral-700">Apagar esta conversa? Não dá para desfazer.</p>
                  <Button type="button" size="sm" disabled={pending} onClick={() => forget(c.id)}>{pending ? "Apagando…" : "Apagar"}</Button>
                  <Button type="button" size="sm" variant="outline" onClick={() => setAsking(null)}>Manter</Button>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </Sheet>
  );
}
