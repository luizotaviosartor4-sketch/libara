"use client";

import Link from "next/link";
import { useState } from "react";
import { ArrowUpRight, Check, Copy, Database, MessageCircle } from "lucide-react";
import { blocks, type Inline, type Source } from "@/lib/ai/text";
import { cn } from "@/lib/utils/format";

function Parts({ parts }: { parts: Inline[] }) {
  return parts.map((p, i) => {
    const body = p.bold ? <strong className="font-semibold text-navy-950">{p.text}</strong> : p.text;
    return p.href ? <Link key={i} href={p.href} className="font-medium text-navy-950 underline decoration-accent-600 decoration-2 underline-offset-2 hover:bg-accent-100">{body}</Link> : <span key={i}>{body}</span>;
  });
}

export async function copyText(text: string): Promise<boolean> {
  try { await navigator.clipboard.writeText(text); return true; } catch { return false; }
}

/** Mensagem pronta: a pessoa copia ou abre o WhatsApp com o texto, escolhe o contato e envia. */
function Message({ text, open }: { text: string; open: boolean }) {
  const [copied, setCopied] = useState<"yes" | "no" | null>(null);
  const button = "flex h-11 flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl text-sm font-medium transition active:scale-95";
  return (
    <figure className="overflow-hidden rounded-2xl border border-neutral-200 bg-accent-50">
      <figcaption className="px-4 pt-3 text-xs font-medium text-neutral-600">Mensagem para revisar</figcaption>
      <p className="whitespace-pre-wrap break-words px-4 pb-4 pt-1.5 text-navy-950">{text}</p>
      {!open && text && (
        <div className="flex flex-wrap gap-2 border-t border-neutral-200 bg-white p-2.5">
          <button type="button" className={cn(button, "border border-neutral-200 text-navy-950 hover:bg-neutral-50")} onClick={async () => { setCopied((await copyText(text)) ? "yes" : "no"); setTimeout(() => setCopied(null), 2500); }}>
            {copied === "yes" ? <Check aria-hidden className="animate-pop h-4 w-4 text-accent-700" /> : <Copy aria-hidden className="h-4 w-4" />}<span aria-live="polite">{copied === "yes" ? "Copiada" : copied === "no" ? "Não deu para copiar" : "Copiar"}</span>
          </button>
          <a aria-label="Abrir no WhatsApp" href={`https://wa.me/?text=${encodeURIComponent(text)}`} target="_blank" rel="noopener noreferrer" className={cn(button, "btn-shine bg-accent-500 text-navy-950")}><MessageCircle aria-hidden className="h-4 w-4" />WhatsApp</a>
        </div>
      )}
    </figure>
  );
}

export function AnswerText({ text }: { text: string }) {
  return (
    <div className="space-y-3 break-words text-[0.9375rem] leading-relaxed text-neutral-800">
      {blocks(text).map((b, i) => {
        if (b.type === "message") return <Message key={i} text={b.text} open={b.open} />;
        if (b.type === "list") {
          const List = b.ordered ? "ol" : "ul";
          return (
            <List key={i} className="space-y-2.5">
              {b.items.map((item, j) => (
                <li key={j} className="flex gap-3">
                  {b.ordered ? <span aria-hidden className="mt-px grid h-6 w-6 shrink-0 place-items-center rounded-lg bg-navy-950 text-xs font-semibold tabular-nums text-accent-500">{j + 1}</span> : <span aria-hidden className="mt-[0.55rem] h-2 w-2 shrink-0 rounded-[2px] bg-accent-600" />}
                  <span className="min-w-0 flex-1"><Parts parts={item} /></span>
                </li>
              ))}
            </List>
          );
        }
        return <p key={i} className={cn("whitespace-pre-line", b.type === "title" && "font-semibold text-navy-950")}><Parts parts={b.parts} /></p>;
      })}
    </div>
  );
}

/** De onde vieram os números. Quem monta esta lista é o sistema, pelas consultas feitas, e não a IA. */
export function Sources({ sources }: { sources: Source[] }) {
  if (!sources.length) return <p className="flex items-center gap-1.5 text-xs text-neutral-600"><Database aria-hidden className="h-3.5 w-3.5 shrink-0" />Resposta sem consulta aos dados do sistema.</p>;
  return (
    <div>
      <p className="flex items-center gap-1.5 text-xs font-medium text-neutral-600"><Database aria-hidden className="h-3.5 w-3.5 shrink-0" />De onde vieram os dados</p>
      <ul className="stagger-list mt-2 flex flex-wrap gap-2">
        {sources.map((s) => (
          <li key={s.href + s.label} className="max-w-full"><Link href={s.href} className="group flex min-h-9 max-w-full items-center gap-1 rounded-xl border border-neutral-200 bg-white px-3 py-1.5 text-xs font-medium text-navy-950 transition hover:border-accent-600 hover:bg-accent-50 active:scale-95">
            <span className="min-w-0 break-words">{s.label}</span><ArrowUpRight aria-hidden className="h-3.5 w-3.5 shrink-0 text-neutral-500 transition group-hover:-translate-y-0.5 group-hover:translate-x-0.5" /></Link></li>
        ))}
      </ul>
    </div>
  );
}
