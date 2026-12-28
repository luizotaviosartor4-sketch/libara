"use client";

import { useState, useTransition } from "react";
import { Alert, Button, ButtonLink, Card, Field, Input, RollingNumber, Select, StoreScene } from "@/components/ui";
import { buildRows, guessColumns, IMPORT_FIELDS, IMPORT_LIMIT, TEMPLATE, type ImportField } from "@/lib/crm/import";
import { LEAD_SOURCES } from "@/lib/crm/leads";
import { downloadCsv, Issues, readSheetFile, sheetError, SheetDrop, showResult, type SheetData } from "../../sheet-import";
import type { Option } from "../options";
import { importLeadsAction, type ImportResult } from "./actions";

export function ImportLeads({ me, segments, team }: { me: string; segments: Option[]; team: Option[] }) {
  const [sheet, setSheet] = useState<SheetData | null>(null);
  const [columns, setColumns] = useState<Partial<Record<ImportField, number>>>({});
  const [defaults, setDefaults] = useState({ source: "", segment_id: "", owner_id: me });
  const [report, setReport] = useState<ImportResult | null>(null);
  const [error, setError] = useState("");
  const [pending, start] = useTransition();

  const rows = sheet ? buildRows(sheet.rows, sheet.header, columns) : [];

  async function read(file: File | undefined) {
    if (!file) return;
    setError(""); setReport(null); setSheet(null);
    try {
      const next = await readSheetFile(file, IMPORT_FIELDS);
      setSheet(next);
      setColumns(guessColumns(next.rows[next.header]!));
    } catch (e) { setError(sheetError(e)); }
  }
  function send(save: boolean) {
    setError("");
    start(async () => {
      const result = await importLeadsAction({ rows, ...defaults }, save).catch((): ImportResult => ({ error: "Sem conexão. Nada foi cadastrado." }));
      start(() => { if (result.error) setError(result.error); else setReport(result); });
    });
  }
  function reset() {
    setSheet(null); setReport(null); setError("");
  }
  if (report?.imported) {
    return (
      <Card className="overflow-hidden px-6 pb-9 pt-7 text-center">
        <StoreScene className="mx-auto w-52" />
        <p role="status" className="mt-4 text-xl font-semibold text-navy-950"><RollingNumber value={report.ready!} /> {report.ready === 1 ? "loja cadastrada" : "lojas cadastradas"}</p>
        <p className="mx-auto mt-1.5 max-w-sm text-sm text-neutral-600">Já estão na Aquisição e no funil, em “Lead identificado”.</p>
        <div className="mt-5 flex flex-wrap justify-center gap-3">
          <ButtonLink href="/admin/aquisicao">Ver leads</ButtonLink>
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
          <SheetDrop note={`Excel (.xlsx) ou CSV, até ${IMPORT_LIMIT} lojas por vez`} onFile={(f) => void read(f)} />
          <p className="mt-4 text-sm text-neutral-600">
            A primeira linha deve ter os títulos das colunas. Só o nome da loja é obrigatório.{" "}
            <button type="button" onClick={() => downloadCsv("modelo-leads-libara.csv", TEMPLATE)} className="font-medium text-accent-700 hover:underline">Baixar modelo</button>
          </p>
        </Card>
      ) : (
        <>
          <Card className="animate-enter p-5 sm:p-6">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <h2 className="font-semibold text-navy-950">Colunas da planilha</h2>
                <p className="break-words text-sm text-neutral-600">{sheet.name} · {rows.length.toLocaleString("pt-BR")} {rows.length === 1 ? "linha" : "linhas"}</p>
              </div>
              <Button variant="ghost" size="sm" onClick={reset}>Trocar</Button>
            </div>
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              {IMPORT_FIELDS.map((f) => (
                <Field key={f.id} label={f.id === "company_name" ? `${f.label} (obrigatório)` : f.label} htmlFor={`col-${f.id}`} error={f.id === "company_name" && columns.company_name === undefined ? "Escolha a coluna com o nome da loja" : undefined}>
                  <Select id={`col-${f.id}`} value={columns[f.id] ?? ""} disabled={pending}
                    onChange={(e) => { const v = e.target.value; setReport(null); setColumns(({ [f.id]: _old, ...rest }) => (v === "" ? rest : { ...rest, [f.id]: Number(v) })); }}>
                    <option value="">Não importar</option>
                    {sheet.rows[sheet.header]!.map((title, i) => {
                      const sample = sheet.rows.slice(sheet.header + 1).find((r) => r[i]?.trim())?.[i]?.trim();
                      return (title.trim() || sample) && <option key={i} value={i}>{title.trim() || `Coluna ${i + 1}`}{sample ? ` (ex.: ${sample.slice(0, 24)})` : ""}</option>;
                    })}
                  </Select>
                </Field>
              ))}
            </div>
          </Card>
          <Card className="animate-enter p-5 sm:p-6">
            <h2 className="font-semibold text-navy-950">Para todas as lojas</h2>
            <p className="text-sm text-neutral-600">Origem e segmento valem só onde a planilha não informar.</p>
            <div className="mt-4 grid gap-4 sm:grid-cols-3">
              <Field label="Origem" htmlFor="source">
                <Input id="source" list="lead-sources" maxLength={80} placeholder="Lista antiga" value={defaults.source} onChange={(e) => { setReport(null); setDefaults({ ...defaults, source: e.target.value }); }} />
                <datalist id="lead-sources">{LEAD_SOURCES.map((s) => <option key={s} value={s} />)}</datalist>
              </Field>
              <Field label="Segmento" htmlFor="segment_id">
                <Select id="segment_id" value={defaults.segment_id} onChange={(e) => { setReport(null); setDefaults({ ...defaults, segment_id: e.target.value }); }}>
                  <option value="">Não informado</option>{segments.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                </Select>
              </Field>
              <Field label="Responsável" htmlFor="owner_id">
                <Select id="owner_id" value={defaults.owner_id} onChange={(e) => { setReport(null); setDefaults({ ...defaults, owner_id: e.target.value }); }}>
                  <option value="">Sem responsável</option>{team.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                </Select>
              </Field>
            </div>
          </Card>

          {rows.length > IMPORT_LIMIT ? (
            <Alert tone="warning">A planilha tem {rows.length.toLocaleString("pt-BR")} linhas e o limite é {IMPORT_LIMIT} por vez. Divida em arquivos menores.</Alert>
          ) : !report ? (
            <Button size="lg" className="w-full sm:w-auto" disabled={pending || columns.company_name === undefined || !rows.length} onClick={() => send(false)}>{pending ? "Conferindo…" : "Conferir lojas"}</Button>
          ) : (
            // Leva a tela até o resultado, que aparece abaixo do que estava à vista.
            <Card ref={showResult} className="animate-enter scroll-mt-20 p-5 sm:p-6">
              <p role="status" className="text-lg font-semibold text-navy-950">
                {report.ready ? <><RollingNumber value={report.ready} /> {report.ready === 1 ? "loja pronta" : "lojas prontas"} para cadastrar</> : "Nenhuma loja nova para cadastrar"}
              </p>
              <Issues title="Não serão cadastradas: precisam de correção" items={report.problems!} />
              <Issues title="Não serão cadastradas: repetidas" items={report.duplicates!} />
              <Issues title="Serão cadastradas, com um aviso" items={report.warnings!} />
              <div className="mt-5 flex flex-wrap gap-3">
                {report.ready! > 0 && <Button size="lg" disabled={pending} onClick={() => send(true)}>{pending ? "Cadastrando…" : `Cadastrar ${report.ready} ${report.ready === 1 ? "loja" : "lojas"}`}</Button>}
                <Button size="lg" variant="outline" disabled={pending} onClick={reset}>Escolher outra planilha</Button>
              </div>
            </Card>
          )}
        </>
      )}
    </div>
  );
}
