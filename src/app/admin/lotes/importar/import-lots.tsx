"use client";

import { useState, useTransition } from "react";
import { Alert, Button, ButtonLink, Card, Field, RollingNumber, Select } from "@/components/ui";
import { ShelfScene } from "@/components/ui/shelf-scene";
import { buildRows, guessColumns } from "@/lib/crm/import";
import { cleanLot, LOT_FIELDS, LOT_IMPORT_LIMIT, LOT_TEMPLATE, type LotField } from "@/lib/lot-import";
import type { Option } from "../../aquisicao/options";
import { downloadCsv, Issues, readSheetFile, sheetError, SheetDrop, showResult, type SheetData } from "../../sheet-import";
import { importLotsAction, type ImportResult } from "./actions";

export function ImportLots({ categories, suppliers }: { categories: Option[]; suppliers: Option[] }) {
  const [sheet, setSheet] = useState<SheetData | null>(null);
  const [columns, setColumns] = useState<Partial<Record<LotField, number>>>({});
  /** Colunas achadas ao abrir: as outras ficam recolhidas. Não muda enquanto a pessoa ajusta. */
  const [found, setFound] = useState<LotField[]>([]);
  const [defaults, setDefaults] = useState({ supplier_id: "", category_id: "" });
  const [report, setReport] = useState<ImportResult | null>(null);
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  const rows = sheet ? buildRows(sheet.rows, sheet.header, columns, cleanLot) : [];
  const noSupplier = columns.supplier === undefined && !defaults.supplier_id;

  async function read(file: File | undefined) {
    if (!file) return;
    setError(""); setReport(null); setSheet(null);
    try {
      const next = await readSheetFile(file, LOT_FIELDS);
      const map = guessColumns(next.rows[next.header]!, LOT_FIELDS);
      setSheet(next); setColumns(map); setFound(["title", "supplier", ...(Object.keys(map) as LotField[])]);
    } catch (e) { setError(sheetError(e)); }
  }
  function send(save: boolean) {
    setError("");
    start(async () => {
      const result = await importLotsAction({ rows, ...defaults }, save).catch((): ImportResult => ({ error: "Sem conexão. Nada foi cadastrado." }));
      start(() => { if (result.error) setError(result.error); else setReport(result); });
    });
  }
  const picker = (f: (typeof LOT_FIELDS)[number]) => (
    <Field key={f.id} label={f.id === "title" ? `${f.label} (obrigatório)` : f.label} htmlFor={`col-${f.id}`} error={f.id === "title" && columns.title === undefined ? "Escolha a coluna com o nome" : undefined}>
      <Select id={`col-${f.id}`} value={columns[f.id] ?? ""} disabled={pending}
        onChange={(e) => { const v = e.target.value; setReport(null); setColumns(({ [f.id]: _old, ...rest }) => (v === "" ? rest : { ...rest, [f.id]: Number(v) })); }}>
        <option value="">Não importar</option>
        {sheet!.rows[sheet!.header]!.map((title, i) => {
          const sample = sheet!.rows.slice(sheet!.header + 1).find((r) => r[i]?.trim())?.[i]?.trim();
          return (title.trim() || sample) && <option key={i} value={i}>{title.trim() || `Coluna ${i + 1}`}{sample ? ` (ex.: ${sample.slice(0, 24)})` : ""}</option>;
        })}
      </Select>
    </Field>
  );
  const others = LOT_FIELDS.filter((f) => !found.includes(f.id));
  const reset = () => { setSheet(null); setReport(null); setError(""); };

  if (report?.imported) {
    return (
      <Card className="overflow-hidden px-6 pb-9 pt-7 text-center">
        <ShelfScene className="mx-auto w-52" />
        <p role="status" className="mt-4 text-xl font-semibold text-navy-950"><RollingNumber value={report.ready!} /> {report.ready === 1 ? "lote cadastrado" : "lotes cadastrados"}</p>
        <p className="mx-auto mt-1.5 max-w-sm text-sm text-neutral-600">Entraram como rascunho e com o estoque “não verificado”. Confira cada um antes de enviar para análise.</p>
        <div className="mt-5 flex flex-wrap justify-center gap-3">
          <ButtonLink href="/admin/lotes?situacao=draft">Ver rascunhos</ButtonLink>
          <Button variant="outline" onClick={reset}>Importar outra planilha</Button>
        </div>
      </Card>
    );
  }
  return (
    <div className="space-y-5">
      {error && <Alert tone="error">{error}</Alert>}
      {!sheet ? (
        <Card className="p-5 sm:p-6">
          <SheetDrop note={`Excel (.xlsx) ou CSV, até ${LOT_IMPORT_LIMIT} lotes por vez`} onFile={(f) => void read(f)} />
          <p className="mt-4 text-sm text-neutral-600">
            A primeira linha deve ter os títulos das colunas. Só o nome da mercadoria e o fornecedor são obrigatórios.{" "}
            <button type="button" onClick={() => downloadCsv("modelo-lotes-libara.csv", LOT_TEMPLATE)} className="font-medium text-accent-700 hover:underline">Baixar modelo</button>
          </p>
        </Card>
      ) : (
        <>
          <Card className="animate-enter p-5 sm:p-6">
            <h2 className="font-semibold text-navy-950">Para todas as linhas</h2>
            <p className="text-sm text-neutral-600">Valem só onde a planilha não informar.</p>
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <Field label="Fornecedor" htmlFor="supplier_id" error={noSupplier ? "A planilha não tem esta coluna. Escolha aqui" : undefined}>
                <Select id="supplier_id" value={defaults.supplier_id} disabled={pending} aria-invalid={noSupplier} onChange={(e) => { setReport(null); setDefaults({ ...defaults, supplier_id: e.target.value }); }}>
                  <option value="">Vem da planilha</option>{suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                </Select>
              </Field>
              <Field label="Categoria" htmlFor="category_id">
                <Select id="category_id" value={defaults.category_id} disabled={pending} onChange={(e) => { setReport(null); setDefaults({ ...defaults, category_id: e.target.value }); }}>
                  <option value="">Não informada</option>{categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </Select>
              </Field>
            </div>
          </Card>
          <Card className="animate-enter p-5 sm:p-6">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <h2 className="font-semibold text-navy-950">Colunas da planilha</h2>
                <p className="break-words text-sm text-neutral-600">{sheet.name} · {rows.length.toLocaleString("pt-BR")} {rows.length === 1 ? "linha" : "linhas"}</p>
              </div>
              <Button variant="ghost" size="sm" onClick={reset}>Trocar</Button>
            </div>
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              {LOT_FIELDS.filter((f) => found.includes(f.id)).map(picker)}
            </div>
            {others.length > 0 && (
              <details className="mt-4"><summary className="min-h-10 cursor-pointer py-2 text-sm font-medium text-neutral-800">Outras colunas ({others.length})</summary>
                <div className="mt-2 grid gap-4 sm:grid-cols-2">{others.map(picker)}</div></details>
            )}
          </Card>
          {rows.length > LOT_IMPORT_LIMIT ? (
            <Alert tone="warning">A planilha tem {rows.length.toLocaleString("pt-BR")} linhas e o limite é {LOT_IMPORT_LIMIT} por vez. Divida em arquivos menores.</Alert>
          ) : !report ? (
            <Button size="lg" className="w-full sm:w-auto" disabled={pending || columns.title === undefined || noSupplier || !rows.length} onClick={() => send(false)}>{pending ? "Conferindo…" : "Conferir lotes"}</Button>
          ) : (
            <Card ref={showResult} className="animate-enter scroll-mt-20 p-5 sm:p-6">
              <p role="status" className="text-lg font-semibold text-navy-950">
                {report.ready ? <><RollingNumber value={report.ready} /> {report.ready === 1 ? "lote pronto" : "lotes prontos"} para cadastrar</> : "Nenhum lote novo para cadastrar"}
              </p>
              <Issues title="Não serão cadastrados: precisam de correção" items={report.problems!} />
              <Issues title="Não serão cadastrados: repetidos" items={report.duplicates!} />
              <Issues title="Serão cadastrados, com um aviso" items={report.warnings!} />
              <div className="mt-5 flex flex-wrap gap-3">
                {report.ready! > 0 && <Button size="lg" disabled={pending} onClick={() => send(true)}>{pending ? "Cadastrando…" : `Cadastrar ${report.ready} ${report.ready === 1 ? "lote" : "lotes"}`}</Button>}
                <Button size="lg" variant="outline" disabled={pending} onClick={reset}>Escolher outra planilha</Button>
              </div>
            </Card>
          )}
        </>
      )}
    </div>
  );
}
