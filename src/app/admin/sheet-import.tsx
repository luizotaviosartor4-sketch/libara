"use client";

import { useState } from "react";
import { FileSpreadsheet, TriangleAlert } from "lucide-react";
import { cellText, decodeText, findHeader, guessColumns, parseCsv, type SheetField } from "@/lib/crm/import";
import type { PdfRecord, PdfText } from "@/lib/crm/pdf";
import { Field, Select } from "@/components/ui";
import { cn } from "@/lib/utils/format";

/** Peças das importações de planilha (leads e lotes). */
export type SheetData = { name: string; rows: string[][]; header: number; /** impressão digital do arquivo e número deste envio */ hash: string; run: string;
  /** Veio de um PDF: com colunas próprias ("table") ou montado a partir de fichas e texto ("records"). */ pdf?: "table" | "records" };
export type RowIssue = { line: number; name: string; reason: string };
const MAX_BYTES = 5 * 1024 * 1024;
const MAX_PDF_BYTES = 20 * 1024 * 1024, MAX_PDF_PAGES = 100;
class SheetError extends Error {}
export const isPdf = (file: File) => /\.pdf$/i.test(file.name) || file.type === "application/pdf";
const PDF_EMPTY = "Li o texto deste PDF, mas não encontrei nenhuma empresa com nome, CNPJ, telefone ou e-mail.";

/** Texto do PDF com a posição na página. A leitura acontece no aparelho: o arquivo não sai dele. */
async function readPdfPages(file: File): Promise<PdfText[][]> {
  if (file.size > MAX_PDF_BYTES) throw new SheetError("O PDF passa de 20 MB. Separe só as páginas com os dados e tente de novo.");
  // Só baixa o leitor de PDF quando ele é usado.
  const { getDocumentProxy } = await import("unpdf");
  const pdf = await getDocumentProxy(new Uint8Array(await file.arrayBuffer())).catch((e: unknown) => {
    throw new SheetError((e as Error)?.name === "PasswordException" ? "Este PDF tem senha. Salve uma cópia sem senha e tente de novo." : "Não foi possível abrir este PDF. Baixe o arquivo de novo e tente outra vez.");
  });
  if (pdf.numPages > MAX_PDF_PAGES) throw new SheetError(`O PDF tem ${pdf.numPages} páginas e o limite é ${MAX_PDF_PAGES}. Separe só as páginas com os dados.`);
  const pages: PdfText[][] = [];
  for (let n = 1; n <= pdf.numPages; n++) {
    const page = await pdf.getPage(n), view = page.getViewport({ scale: 1 }), { items } = await page.getTextContent();
    pages.push(items.flatMap((i) => {
      if (!("str" in i)) return [];
      // Pela posição na tela, a página deitada também é lida na ordem certa.
      const [x, y] = view.convertToViewportPoint(i.transform[4], i.transform[5]) as [number, number];
      return [{ text: i.str, x, y: -y, w: i.width, h: Math.hypot(i.transform[2], i.transform[3]) || i.height }];
    }));
  }
  if (!pages.some((p) => p.some((i) => i.text.trim()))) throw new SheetError("Este PDF é uma foto ou um documento escaneado: não tem texto para ler. Peça o arquivo original ou preencha à mão.");
  return pages;
}
/** Empresas de um PDF, para preencher um cadastro. */
export async function readPdfRecords(file: File, fields: readonly SheetField[]): Promise<PdfRecord[]> {
  if (!isPdf(file)) throw new SheetError("Escolha um arquivo PDF.");
  const pages = await readPdfPages(file), { pdfRecords, pdfRows, rowsToRecords } = await import("@/lib/crm/pdf"), found = pdfRows(pages, fields);
  if (!found) throw new SheetError(PDF_EMPTY);
  return found.kind === "table" ? rowsToRecords(found.rows, guessColumns(found.rows[0]!, fields)) : pdfRecords(pages);
}

export async function readSheetFile(file: File, fields: readonly SheetField[], allowPdf = false, pdfTable?: { nameField: string; empty: string }): Promise<SheetData> {
  let header = 0, pdf: SheetData["pdf"];
  if (!isPdf(file) && file.size > MAX_BYTES) throw new SheetError("O arquivo passa de 5 MB. Deixe só a lista e tente de novo.");
  let rows: string[][];
  if (/\.xlsx$/i.test(file.name)) {
    // Só baixa o leitor de Excel quando ele é usado.
    const { readSheet } = await import("read-excel-file/universal-single-thread");
    rows = (await readSheet(file)).map((r) => r.map(cellText));
  } else if (/\.(csv|txt|tsv)$/i.test(file.name)) {
    rows = parseCsv(decodeText(new Uint8Array(await file.arrayBuffer())));
  } else if (allowPdf && isPdf(file)) {
    const pages = await readPdfPages(file), { pdfRows } = await import("@/lib/crm/pdf"), found = pdfRows(pages, fields, pdfTable?.nameField);
    if (!found) throw new SheetError(pdfTable?.empty ?? PDF_EMPTY);
    rows = found.rows; pdf = found.kind;
  } else {
    throw new SheetError(allowPdf ? "Use um arquivo PDF, .xlsx (Excel) ou .csv. No Google Planilhas: Arquivo → Fazer download." : "Use um arquivo .xlsx (Excel) ou .csv. No Google Planilhas: Arquivo → Fazer download.");
  }
  if (!pdf) header = findHeader(rows, fields);
  if (!rows.slice(header + 1).some((r) => r.some((c) => c.trim()))) throw new SheetError("A planilha não tem nenhuma linha preenchida abaixo dos títulos.");
  const digest = await crypto.subtle.digest("SHA-256", await file.arrayBuffer());
  const hash = [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
  return { name: file.name, rows, header, hash, run: crypto.randomUUID(), pdf };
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

export function SheetDrop({ note, pdf, onFile }: { note: string; pdf?: boolean; onFile: (file: File | undefined) => void }) {
  const [over, setOver] = useState(false);
  return (
      <label onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)}
        onDrop={(e) => { e.preventDefault(); setOver(false); onFile(e.dataTransfer.files[0]); }}
        className={cn("group grid cursor-pointer place-items-center rounded-2xl border-2 border-dashed px-5 py-10 text-center transition focus-within:border-accent-600", over ? "scale-[1.01] border-accent-600 bg-accent-50" : "border-neutral-300 hover:border-accent-600 hover:bg-neutral-50")}>
        <span aria-hidden className="brand-surface relative grid h-16 w-16 place-items-center rounded-2xl text-white transition-transform duration-300 group-hover:-rotate-6 group-hover:scale-105">
          <FileSpreadsheet className="h-7 w-7" />
          <span className="animate-dot-drop absolute -right-1 -top-1 h-4 w-4 rounded-[22%] bg-accent-500 ring-2 ring-white" />
        </span>
        <span className="mt-4 font-semibold text-navy-950">{pdf ? "Escolher PDF ou planilha" : "Escolher planilha"}</span>
        <span className="mt-1 text-sm text-neutral-600">{note}</span>
        <input type="file" accept={`${pdf ? ".pdf,application/pdf," : ""}.xlsx,.csv,.txt,.tsv,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet`} className="sr-only"
          onChange={(e) => { onFile(e.target.files?.[0]); e.target.value = ""; }} />
      </label>
  );
}

/** Escolha da coluna de um campo, com um exemplo do que há nela. */
export function ColumnSelect({ id, label, sheet, value, error, disabled, onPick }: { id: string; label: string; sheet: SheetData; value?: number; error?: string; disabled?: boolean; onPick: (column?: number) => void }) {
  return (
    <Field label={label} htmlFor={`col-${id}`} error={error}>
      <Select id={`col-${id}`} value={value ?? ""} disabled={disabled} onChange={(e) => onPick(e.target.value === "" ? undefined : Number(e.target.value))}>
        <option value="">Não importar</option>
        {sheet.rows[sheet.header]!.map((title, i) => {
          const sample = sheet.rows.slice(sheet.header + 1).find((r) => r[i]?.trim())?.[i]?.trim();
          return (title.trim() || sample) && <option key={i} value={i}>{title.trim() || `Coluna ${i + 1}`}{sample ? ` (ex.: ${sample.slice(0, 24)})` : ""}</option>;
        })}
      </Select>
    </Field>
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
