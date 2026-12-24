"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState, useTransition } from "react";
import { ChevronDown, FileDown, FileSpreadsheet, LoaderCircle } from "lucide-react";
import { Button, Card } from "@/components/ui";
import { Toast, type Notice } from "@/components/ui/toast";
import { cellText, type Column, type Row } from "@/lib/reports/build";
import { checkDates } from "@/lib/reports/period";
import { cn } from "@/lib/utils/format";

/** Datas livres. Só aplica ao tocar em "Ver", com as duas conferidas. */
export function DateRange({ from, to, error: initial }: { from: string; to: string; error?: string }) {
  const router = useRouter(), current = useSearchParams();
  const [a, setA] = useState(from), [b, setB] = useState(to), [error, setError] = useState(initial ?? null);
  const [pending, start] = useTransition();
  function submit(e: React.FormEvent) {
    e.preventDefault();
    const wrong = checkDates(a, b);
    setError(wrong);
    if (wrong) return;
    const params = new URLSearchParams(current);
    params.set("de", a); params.set("ate", b);
    start(() => router.replace(`/admin/relatorios?${params}`, { scroll: false }));
  }
  const field = (label: string, value: string, set: (v: string) => void) => (
    <label className="relative block min-w-0 rounded-2xl bg-white/10 ring-1 ring-inset ring-white/15 focus-within:ring-2 focus-within:ring-accent-500">
      <span className="pointer-events-none absolute left-4 top-1.5 text-xs text-navy-200">{label}</span>
      <input type="date" value={value} max="2100-12-31" aria-invalid={Boolean(error)} onChange={(e) => { set(e.target.value); setError(null); }} className="h-12 w-full min-w-0 bg-transparent pl-4 pr-2 pt-4 text-sm font-medium text-white outline-none [color-scheme:dark]" />
    </label>
  );
  return (
    <form onSubmit={submit} noValidate className="animate-enter mt-3 max-w-2xl">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-[1fr_1fr_auto]">
        {field("De", a, setA)}{field("Até", b, setB)}
        <Button size="lg" disabled={pending} className="col-span-2 sm:col-span-1">{pending ? "Buscando…" : "Ver"}</Button>
      </div>
      {error && <p role="alert" className="mt-2 text-sm text-red-200">{error}</p>}
    </form>
  );
}

/** Baixar a planilha ou salvar em PDF pela impressão do aparelho. */
export function Actions({ disabled }: { disabled: boolean }) {
  const params = useSearchParams();
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<Notice | null>(null);
  async function download() {
    setBusy(true);
    try {
      const res = await fetch(`/api/relatorios?${params}`);
      if (!res.ok || res.redirected) throw new Error(((await res.json().catch(() => null)) as { error?: string } | null)?.error ?? "Não foi possível gerar a planilha. Tente de novo.");
      const name = /filename="([^"]+)"/.exec(res.headers.get("Content-Disposition") ?? "")?.[1] ?? "libara-relatorio.xlsx";
      const url = URL.createObjectURL(await res.blob()), a = document.createElement("a");
      a.href = url; a.download = name; document.body.append(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
      setNotice({ key: Date.now(), text: "Planilha baixada.", error: false });
    } catch (e) {
      setNotice({ key: Date.now(), text: e instanceof TypeError ? "Sem conexão. Confira a internet e tente de novo." : (e as Error).message, error: true });
    } finally { setBusy(false); }
  }
  return (
    <div className="grid grid-cols-2 gap-3 sm:flex sm:justify-end">
      <Button type="button" variant="outline" disabled={disabled || busy} onClick={download}>{busy ? <LoaderCircle aria-hidden className="h-4 w-4 animate-spin" /> : <FileSpreadsheet aria-hidden className="h-4 w-4" />}{busy ? "Gerando…" : "Planilha"}</Button>
      <Button type="button" variant="outline" disabled={disabled} onClick={() => window.print()}><FileDown aria-hidden className="h-4 w-4" />Salvar em PDF</Button>
      <Toast notice={notice} onClose={() => setNotice(null)} />
    </div>
  );
}

const STEP = 30;
const right = (c: Column) => c.kind !== "text" && c.kind !== "date";

/** Tabela no computador; no celular, uma linha por item com o valor principal em destaque. */
export function Rows({ columns, rows, totals }: { columns: Column[]; rows: Row[]; totals: Row["cells"] | null }) {
  const [shown, setShown] = useState(STEP);
  const list = rows.slice(0, shown), main = Math.max(0, columns.findIndex((c) => c.main));
  const seen = columns.map((c, i) => ({ ...c, i })).filter((c) => !c.sheet);
  const tone = (r: Row) => (r.tone === "bad" ? "text-red-700" : r.tone === "good" ? "text-accent-700" : "");
  const status = columns.findIndex((c) => c.label === "Situação");
  const share = (r: Row) => r.part !== undefined && <span aria-hidden className="mt-2 block h-1.5 overflow-hidden rounded-r bg-accent-50"><span className="animate-grow-x block h-full origin-left rounded-r bg-chart" style={{ width: `${Math.max(r.part * 100, r.part > 0 ? 1 : 0)}%` }} /></span>;
  const title = (r: Row) => (r.href ? <Link href={r.href} className="underline decoration-neutral-300 underline-offset-2 hover:decoration-accent-600">{r.cells[0]}</Link> : r.cells[0]);
  return (
    <Card className="overflow-hidden">
      <div className="hidden overflow-x-auto md:block">
        <table className="w-full text-sm">
          <thead><tr className="border-b border-neutral-200 text-xs text-neutral-600">{seen.map((c) => <th key={c.label} scope="col" className={cn("whitespace-nowrap px-3 py-3 font-medium first:pl-6 last:pr-6", right(c) ? "text-right" : "text-left")}>{c.label}</th>)}</tr></thead>
          <tbody>
            {list.map((r) => (
              <tr key={r.id} className="border-b border-neutral-100 transition-colors last:border-0 hover:bg-neutral-50">
                {seen.map((c) => c.i === 0
                  ? <th key={c.i} scope="row" className="min-w-40 py-3 pl-6 pr-3 text-left font-medium text-navy-950"><span className="break-words">{title(r)}</span>{share(r)}</th>
                  : <td key={c.i} className={cn("px-3 py-3 last:pr-6", right(c) ? "whitespace-nowrap text-right tabular-nums" : c.keep || c.kind === "date" ? "whitespace-nowrap tabular-nums" : "break-words", c.main ? "font-semibold text-navy-950" : "text-neutral-700", c.i === status && tone(r))}>{cellText(r.cells[c.i]!, c.kind, r.unit) || <span className="text-neutral-500">–</span>}</td>)}
              </tr>
            ))}
          </tbody>
          {totals && <tfoot><tr className="border-t-2 border-navy-950 font-semibold text-navy-950">{seen.map((c) => <td key={c.i} className={cn("whitespace-nowrap px-3 py-3.5 first:pl-6 last:pr-6", right(c) && "text-right tabular-nums")}>{cellText(totals[c.i]!, c.i ? c.kind : "text")}</td>)}</tr></tfoot>}
        </table>
      </div>
      <ul className="divide-y divide-neutral-100 md:hidden">
        {list.map((r) => (
          <li key={r.id} className="px-4 py-3.5">
            <p className="flex items-baseline justify-between gap-3"><span className="min-w-0 break-words font-medium text-navy-950">{title(r)}</span><span className="shrink-0 font-semibold tabular-nums text-navy-950">{cellText(r.cells[main]!, columns[main]!.kind, r.unit)}</span></p>
            <dl className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-xs text-neutral-600">
              {seen.filter((c) => c.i && c.i !== main).map((c) => {
                // Zero só ocupa espaço no celular: entradas, saídas e valores zerados ficam de fora.
                const text = r.cells[c.i] === 0 && c.kind !== "int" ? "" : cellText(r.cells[c.i]!, c.kind, r.unit);
                return text && <div key={c.i} className="flex gap-1"><dt className={cn(c.i === status && "sr-only")}>{c.label}</dt><dd className={cn("font-medium tabular-nums text-neutral-800", c.i === status && tone(r))}>{text}</dd></div>;
              })}
            </dl>
            {share(r)}
          </li>
        ))}
        {totals && totals[main] !== null && <li className="flex justify-between border-t-2 border-navy-950 px-4 py-4 font-semibold text-navy-950"><span>Total</span><span className="tabular-nums">{cellText(totals[main]!, columns[main]!.kind)}</span></li>}
      </ul>
      {rows.length > shown && <div className="border-t border-neutral-100 p-3 text-center"><Button type="button" variant="outline" size="sm" onClick={() => setShown(shown + STEP * 3)}><ChevronDown aria-hidden className="h-4 w-4" />Mostrar mais ({(rows.length - shown).toLocaleString("pt-BR")})</Button></div>}
    </Card>
  );
}
