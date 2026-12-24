"use client";

import { useEffect, useState } from "react";
import { flushSync } from "react-dom";
import { Logo } from "@/components/ui";
import { cellText, type Report } from "@/lib/reports/build";
import { cn, formatDateTime } from "@/lib/utils/format";

const right = (kind: string) => kind !== "text" && kind !== "date";
/** Folha do relatório: montada só na hora de imprimir ou salvar em PDF, com todas as linhas trazidas. */
export function ReportDocument({ report: r, period, filter, company }: { report: Report; period: string; filter: string; company: string }) {
  const [printing, setPrinting] = useState(false);
  useEffect(() => {
    const show = () => flushSync(() => setPrinting(true)), hide = () => setPrinting(false);
    window.addEventListener("beforeprint", show); window.addEventListener("afterprint", hide);
    return () => { window.removeEventListener("beforeprint", show); window.removeEventListener("afterprint", hide); };
  }, []);
  if (!printing) return null;
  const seen = r.columns.map((c, i) => ({ ...c, i })).filter((c) => !c.sheet);
  return (
    <article className="hidden text-[9.5pt] leading-snug text-neutral-900 print:block">
      <header className="flex items-start justify-between gap-8 border-b-2 border-navy-950 pb-4">
        <div><Logo className="block" /><p className="mt-2 text-[9pt] text-neutral-700">{company}</p></div>
        <div className="text-right"><p className="text-[16pt] font-bold text-navy-950">{r.title}</p><p className="text-[9pt] text-neutral-700">{period}<span className="block">{filter}</span></p></div>
      </header>
      <dl className="mt-4 grid grid-cols-4 gap-4">{r.facts.map((f) => <div key={f.label}><dt className="text-[8.5pt] text-neutral-700">{f.label}</dt><dd className="text-[13pt] font-semibold tabular-nums text-navy-950">{cellText(f.value, f.kind) || "Sem dados"}</dd></div>)}</dl>
      <table className="mt-5 w-full border-collapse text-[8.5pt]">
        <thead><tr className="border-b border-neutral-400 text-left text-[8pt] text-neutral-700">{seen.map((c) => <th key={c.i} className={cn("px-1.5 py-1.5 font-medium first:pl-0 last:pr-0", right(c.kind) && "text-right")}>{c.label}</th>)}</tr></thead>
        <tbody>
          {r.rows.map((row) => <tr key={row.id} className="break-inside-avoid border-b border-neutral-200 align-top">{seen.map((c) => <td key={c.i} className={cn("px-1.5 py-1.5 first:pl-0 last:pr-0", right(c.kind) ? "whitespace-nowrap text-right tabular-nums" : (c.keep || c.kind === "date") && "whitespace-nowrap")}>{cellText(row.cells[c.i]!, c.kind, row.unit)}</td>)}</tr>)}
          {r.totals && <tr className="break-inside-avoid border-t-2 border-navy-950 font-bold">{seen.map((c) => <td key={c.i} className={cn("px-1.5 py-2 first:pl-0 last:pr-0", right(c.kind) && "whitespace-nowrap text-right tabular-nums")}>{cellText(r.totals![c.i]!, c.i ? c.kind : "text")}</td>)}</tr>}
        </tbody>
      </table>
      <footer className="mt-4 text-[8pt] text-neutral-700">{r.notes.map((n) => <p key={n}>{n}</p>)}<p>Gerado em {formatDateTime(new Date())}.</p></footer>
    </article>
  );
}
