"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { FileText } from "lucide-react";
import { Alert, Card, Field, Select } from "@/components/ui";
import { cleanValue, SUPPLIER_IMPORT_FIELDS } from "@/lib/crm/import";
import type { PdfRecord } from "@/lib/crm/pdf";
import { formatDocument } from "@/lib/validation/documents";
import type { Option } from "../../aquisicao/options";
import { readPdfRecords, sheetError } from "../../sheet-import";
import { SupplierForm } from "../supplier-form";

/** Dados do PDF nos campos do cadastro. */
function toForm(r: PdfRecord): Record<string, string> {
  const clean = { ...Object.fromEntries((["document", "whatsapp", "phone", "state"] as const).flatMap((f) => (r[f] ? [[f, cleanValue(f, r[f])]] : []))) };
  return Object.fromEntries(Object.entries({
    legal_name: r.company_name ?? r.trade_name, trade_name: r.company_name ? r.trade_name : undefined, contact_name: r.contact_name, email: r.email, city: r.city, products_available: r.products,
    ...clean, document: clean.document && formatDocument(clean.document),
  }).filter((e): e is [string, string] => Boolean(e[1])));
}

/** Cadastro de fornecedor, com a opção de preencher a partir de um PDF. Nada é salvo antes de a pessoa conferir. */
export function NewSupplier({ segments, canImport }: { segments: Option[]; canImport: boolean }) {
  const box = useRef<HTMLDivElement>(null);
  const [fill, setFill] = useState<{ n: number; initial: Record<string, string>; chosen: string[] }>({ n: 0, initial: {}, chosen: [] });
  const [found, setFound] = useState<{ file: string; records: PdfRecord[]; picked: number | null } | null>(null);
  const [error, setError] = useState("");
  const [reading, setReading] = useState(false);

  function apply(r: PdfRecord) {
    // O que a pessoa já tinha digitado continua, a não ser onde o PDF trouxe o dado.
    const form = box.current?.querySelector("form"), data = form ? new FormData(form) : new FormData();
    const typed = Object.fromEntries([...data].filter((e): e is [string, string] => typeof e[1] === "string" && e[0] !== "segments"));
    setFill((f) => ({ n: f.n + 1, initial: { ...typed, ...toForm(r) }, chosen: data.getAll("segments").map(String) }));
  }
  async function read(file: File | undefined) {
    if (!file) return;
    setError(""); setFound(null); setReading(true);
    try {
      const records = await readPdfRecords(file, SUPPLIER_IMPORT_FIELDS);
      setFound({ file: file.name, records, picked: records.length === 1 ? 0 : null });
      if (records.length === 1) apply(records[0]!);
    } catch (e) { setError(sheetError(e)); } finally { setReading(false); }
  }
  return (
    <div ref={box} className="space-y-5">
      <Card className="p-5 sm:p-6">
        <label className="group flex cursor-pointer items-center gap-4 rounded-2xl focus-within:outline-2 focus-within:outline-offset-4 focus-within:outline-accent-600">
          <span aria-hidden className="brand-surface grid h-12 w-12 shrink-0 place-items-center rounded-2xl text-white transition-transform duration-300 group-hover:-rotate-6 group-hover:scale-105"><FileText className="h-6 w-6" /></span>
          <span className="min-w-0">
            <span className="block font-semibold text-navy-950">{reading ? "Lendo o PDF…" : "Preencher com um PDF"}</span>
            <span className="block text-sm text-neutral-600">Cartão CNPJ, ficha ou proposta, com texto (não foto). Você confere antes de salvar.</span>
          </span>
          <input type="file" accept=".pdf,application/pdf" className="sr-only" disabled={reading} onChange={(e) => { void read(e.target.files?.[0]); e.target.value = ""; }} />
        </label>
        {error && <Alert tone="error" className="mt-4">{error}</Alert>}
        {found && found.records.length > 1 && (
          <div className="mt-4 animate-enter">
            <Field label={`O PDF tem ${found.records.length.toLocaleString("pt-BR")} empresas. Qual cadastrar?`} htmlFor="pdf-company">
              <Select id="pdf-company" value={found.picked ?? ""} onChange={(e) => { if (e.target.value === "") return; const i = Number(e.target.value); setFound({ ...found, picked: i }); apply(found.records[i]!); }}>
                <option value="">Escolha a empresa</option>
                {found.records.map((r, i) => <option key={i} value={i}>{r.company_name ?? r.trade_name ?? r.document ?? `Empresa ${i + 1}`}</option>)}
              </Select>
            </Field>
            {canImport && <p className="mt-2 text-sm text-neutral-600">Para trazer todas de uma vez, use <Link href="/admin/aquisicao/importar?tipo=fornecedores" className="font-medium text-accent-700 hover:underline">Importar PDF ou planilha</Link>. Elas entram na Captação.</p>}
          </div>
        )}
        {found && found.picked !== null && <Alert tone="success" className="mt-4">Preenchido com “{found.file}”. Confira os campos abaixo antes de salvar.</Alert>}
      </Card>
      <SupplierForm key={fill.n} initial={fill.initial} chosen={fill.chosen} segments={segments} back="/admin/fornecedores" />
    </div>
  );
}
