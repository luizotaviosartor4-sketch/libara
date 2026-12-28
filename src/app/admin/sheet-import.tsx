"use client";

import { useState } from "react";
import { FileSpreadsheet, TriangleAlert } from "lucide-react";
import { cellText, decodeText, findHeader, parseCsv, type SheetField } from "@/lib/crm/import";
import { cn } from "@/lib/utils/format";

/** Peças das importações de planilha (leads e lotes). */
export type SheetData = { name: string; rows: string[][]; header: number; /** impressão digital do arquivo e número deste envio */ hash: string; run: string };
export type RowIssue = { line: number; name: string; reason: string };
const MAX_BYTES = 5 * 1024 * 1024;
class SheetError extends Error {}

export async function readSheetFile(file: File, fields: readonly SheetField[]): Promise<SheetData> {
  if (file.size > MAX_BYTES) throw new SheetError("O arquivo passa de 5 MB. Deixe só a lista e tente de novo.");
  let rows: string[][];
  if (/\.xlsx$/i.test(file.name)) {
    // Só baixa o leitor de Excel quando ele é usado.
    const { readSheet } = await import("read-excel-file/universal-single-thread");
    rows = (await readSheet(file)).map((r) => r.map(cellText));
  } else if (/\.(csv|txt|tsv)$/i.test(file.name)) {
    rows = parseCsv(decodeText(new Uint8Array(await file.arrayBuffer())));
  } else {
    throw new SheetError("Use um arquivo .xlsx (Excel) ou .csv. No Google Planilhas: Arquivo → Fazer download.");
  }
  const header = findHeader(rows, fields);
  if (!rows.slice(header + 1).some((r) => r.some((c) => c.trim()))) throw new SheetError("A planilha não tem nenhuma linha preenchida abaixo dos títulos.");
  const digest = await crypto.subtle.digest("SHA-256", await file.arrayBuffer());
  const hash = [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
  return { name: file.name, rows, header, hash, run: crypto.randomUUID() };
}
/** Mensagens próprias vão para a tela; as da biblioteca (em inglês), não. */
export const sheetError = (e: unknown) => (e instanceof SheetError ? e.message : "Não foi possível abrir este arquivo. Salve de novo como .xlsx ou .csv e tente outra vez.");

export function downloadCsv(name: string, content: string) {
  // BOM: o Excel abre o arquivo com os acentos certos.
  const url = URL.createObjectURL(new Blob(["\uFEFF", content], { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url; a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function SheetDrop({ note, onFile }: { note: string; onFile: (file: File | undefined) => void }) {
  const [over, setOver] = useState(false);
  return (
      <label onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)}
        onDrop={(e) => { e.preventDefault(); setOver(false); onFile(e.dataTransfer.files[0]); }}
        className={cn("group grid cursor-pointer place-items-center rounded-2xl border-2 border-dashed px-5 py-10 text-center transition focus-within:border-accent-600", over ? "scale-[1.01] border-accent-600 bg-accent-50" : "border-neutral-300 hover:border-accent-600 hover:bg-neutral-50")}>
        <span aria-hidden className="brand-surface relative grid h-16 w-16 place-items-center rounded-2xl text-white transition-transform duration-300 group-hover:-rotate-6 group-hover:scale-105">
          <FileSpreadsheet className="h-7 w-7" />
          <span className="animate-dot-drop absolute -right-1 -top-1 h-4 w-4 rounded-[22%] bg-accent-500 ring-2 ring-white" />
        </span>
        <span className="mt-4 font-semibold text-navy-950">Escolher planilha</span>
        <span className="mt-1 text-sm text-neutral-600">{note}</span>
        <input type="file" accept=".xlsx,.csv,.txt,.tsv,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" className="sr-only"
          onChange={(e) => { onFile(e.target.files?.[0]); e.target.value = ""; }} />
      </label>
  );
}

/** Leva a tela até o resultado, que aparece abaixo do que estava à vista. */
export function showResult(el: HTMLElement | null) {
  el?.scrollIntoView({ block: "start", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
}

export function Issues({ title, items }: { title: string; items: RowIssue[] }) {
  if (!items.length) return null;
  return (
    <details open={items.length <= 5} className="mt-4 rounded-2xl bg-neutral-50 px-4 py-3 text-sm">
      <summary className="cursor-pointer font-medium text-neutral-900"><TriangleAlert aria-hidden className="mr-1.5 inline h-4 w-4 text-amber-700" />{title} ({items.length})</summary>
      <ul className="mt-2 max-h-72 divide-y divide-neutral-200 overflow-y-auto">
        {items.map((i) => <li key={i.line} className="break-words py-2 text-neutral-700"><span className="font-medium text-neutral-900">Linha {i.line} · {i.name}</span><br />{i.reason}</li>)}
      </ul>
    </details>
  );
}
