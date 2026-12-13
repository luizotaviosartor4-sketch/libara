"use client";

import { useState, useTransition } from "react";
import { Alert, Button, Card } from "@/components/ui";
import { cn } from "@/lib/utils/format";
import { askAssistantAction } from "./actions";

type Turn = { role: "user" | "assistant"; content: string };

const SUGGESTIONS = [
  "Quais oportunidades devo priorizar esta semana e por quê?",
  "Quais mercadorias paradas têm mais chance de sair e para quais lojistas?",
  "Que categorias têm procura sem oferta? Que tipo de fornecedor devo buscar?",
  "Quais negócios do pipeline estão parados há muito tempo?",
];

export function AssistantChat({ demo }: { demo: boolean }) {
  const [turns, setTurns] = useState<Turn[]>([]);
  const [question, setQuestion] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  function ask(q: string) {
    const text = q.trim();
    if (text.length < 3 || pending) return;
    setError(null);
    const history = turns;
    setTurns([...history, { role: "user", content: text }]);
    setQuestion("");
    start(async () => {
      const res = await askAssistantAction({ question: text, history, demo });
      if (res.answer) setTurns((t) => [...t, { role: "assistant", content: res.answer! }]);
      else {
        setError(res.error ?? "Erro desconhecido.");
        setTurns(history);
        setQuestion(text);
      }
    });
  }

  return (
    <div className="space-y-4">
      {turns.length === 0 && (
        <div className="grid gap-2 sm:grid-cols-2">
          {SUGGESTIONS.map((s) => (
            <button key={s} type="button" onClick={() => ask(s)} disabled={pending}
              className="rounded-xl border border-neutral-200 bg-white p-3 text-left text-sm text-neutral-700 transition-colors hover:border-accent-300 hover:bg-accent-50/40">
              {s}
            </button>
          ))}
        </div>
      )}
      <div className="space-y-3">
        {turns.map((t, i) => (
          <Card key={i} className={cn("p-4 text-sm", t.role === "user" ? "ml-auto max-w-[85%] bg-navy-950 text-white" : "mr-auto max-w-[95%]")}>
            <p className="whitespace-pre-wrap leading-relaxed">{t.content}</p>
          </Card>
        ))}
        {pending && <p className="text-sm text-neutral-500">Analisando os dados do CRM...</p>}
      </div>
      {error && <Alert tone="error">{error}</Alert>}
      <form onSubmit={(e) => { e.preventDefault(); ask(question); }} className="flex flex-col gap-2 sm:flex-row">
        <textarea value={question} onChange={(e) => setQuestion(e.target.value)} rows={2} maxLength={2000}
          onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); ask(question); } }}
          placeholder="Pergunte sobre oportunidades, mercadorias, lojistas, pipeline..." aria-label="Pergunta"
          className="min-h-12 flex-1 rounded-lg border border-neutral-300 bg-white px-3 py-2.5 text-sm focus:border-accent-500 focus:outline-none focus:ring-4 focus:ring-accent-500/15" />
        <div className="flex gap-2">
          <Button type="submit" disabled={pending || question.trim().length < 3}>Perguntar</Button>
          {turns.length > 0 && <Button type="button" variant="ghost" onClick={() => { setTurns([]); setError(null); }}>Nova conversa</Button>}
        </div>
      </form>
    </div>
  );
}
