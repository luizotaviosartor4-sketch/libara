"use client";

import { useState, useTransition } from "react";
import { ChevronDown } from "lucide-react";
import { Alert, Button, ButtonLink, Card, Field, Input, RollingNumber, Select, StoreScene } from "@/components/ui";
import type { Audience } from "@/lib/acquisition";
import { buildRows, cleanValue, guessColumns, IMPORT_FIELDS, IMPORT_LIMIT, SUPPLIER_IMPORT_FIELDS, SUPPLIER_TEMPLATE, TEMPLATE, type ImportField, type ImportRow, type SheetField } from "@/lib/crm/import";
import { formatPhone } from "@/lib/utils/format";
import { formatDocument } from "@/lib/validation/documents";
import { LEAD_SOURCES } from "@/lib/crm/leads";
import { downloadCsv, Issues, readSheetFile, sheetError, SheetDrop, showResult, type SheetData } from "../../sheet-import";
import type { Option } from "../options";
import { OriginInputs } from "../origin-fields";
import { importContactsAction, type ImportDefaults, type ImportResult } from "./actions";

const TEXT = {
  buyer: { fields: IMPORT_FIELDS as readonly SheetField<ImportField>[], template: TEMPLATE, file: "modelo-leads-libara.csv", name: "nome da loja", one: "loja", many: "lojas", all: "Para todas as lojas", where: "Já estão na Aquisição e no funil, em “Lead identificado”.", home: "/admin/aquisicao", see: "Ver leads" },
  supplier: { fields: SUPPLIER_IMPORT_FIELDS as readonly SheetField<ImportField>[], template: SUPPLIER_TEMPLATE, file: "modelo-fornecedores-libara.csv", name: "nome da empresa", one: "empresa", many: "empresas", all: "Para todas as empresas", where: "Já estão na Captação, em “Novo”, com o estoque “não verificado”.", home: "/admin/captacao", see: "Ver captação" },
};

export function ImportLeads({ audience, me, today, segments, team, tags, sources }: { audience: Audience; me: string; today: string; segments: Option[]; team: Option[]; tags: string[]; sources: string[] }) {
  const t = TEXT[audience], noun = (n: number) => (n === 1 ? t.one : t.many);
  const [sheet, setSheet] = useState<SheetData | null>(null);
  const [columns, setColumns] = useState<Partial<Record<ImportField, number>>>({});
  const [defaults, setDefaults] = useState<ImportDefaults>({ source: "", segment_id: "", owner_id: me, tags: "", legal_basis: "", contact_kind: "", obtained_on: today });
  const [report, setReport] = useState<ImportResult | null>(null);
  const [error, setError] = useState("");
  const [err, setErr] = useState<Record<string, string>>({});
  const [edits, setEdits] = useState<Record<number, ImportRow["values"]>>({});
  const [removed, setRemoved] = useState<number[]>([]);
  const [reading, setReading] = useState(false);
  const [pending, start] = useTransition();

  // No PDF não existe número de linha: conta as empresas a partir de 1. As correções feitas na tela valem sobre o que foi lido.
  const read0 = sheet ? buildRows<ImportField>(sheet.rows, sheet.header, columns, cleanValue).map((r) => (sheet.pdf ? { ...r, line: r.line - 1 } : r)) : [];
  const rows: ImportRow[] = read0.filter((r) => !removed.includes(r.line)).map((r) => (edits[r.line] ? { line: r.line, values: Object.fromEntries(Object.entries({ ...r.values, ...edits[r.line] }).map(([f, v]) => [f, cleanValue(f as ImportField, v)]).filter(([, v]) => v)) } : r));
  const change = (part: Partial<ImportDefaults>) => { setReport(null); setErr({}); setDefaults((d) => ({ ...d, ...part })); };

  async function read(file: File | undefined) {
    if (!file) return;
    setError(""); setReport(null); setSheet(null); setEdits({}); setRemoved([]); setReading(true);
    try {
      const next = await readSheetFile(file, t.fields, true);
      setSheet(next);
      setColumns(guessColumns(next.rows[next.header]!, t.fields));
    } catch (e) { setError(sheetError(e)); } finally { setReading(false); }
  }
  function send(save: boolean) {
    setError("");
    start(async () => {
      const result = await importContactsAction({ audience, run: sheet!.run, file: sheet!.name, hash: sheet!.hash, rows, defaults }, save).catch((): ImportResult => ({ error: "Sem conexão. Nada foi cadastrado." }));
      start(() => { if (result.fields) setErr(result.fields); else if (result.error) setError(result.error); else setReport(result); });
    });
  }
  function reset() {
    setSheet(null); setReport(null); setError(""); setEdits({}); setRemoved([]);
  }
  if (report?.imported) {
    return (
      <Card className="overflow-hidden px-6 pb-9 pt-7 text-center">
        <StoreScene className="mx-auto w-52" />
        <p role="status" className="mt-4 text-xl font-semibold text-navy-950"><RollingNumber value={report.ready!} /> {noun(report.ready!)} {report.ready === 1 ? "cadastrada" : "cadastradas"}</p>
        <p className="mx-auto mt-1.5 max-w-sm text-sm text-neutral-600">{t.where}</p>
        {(report.problems!.length > 0 || report.duplicates!.length > 0) && <p className="mx-auto mt-1.5 max-w-sm text-sm text-neutral-600">{(report.problems!.length + report.duplicates!.length).toLocaleString("pt-BR")} {report.problems!.length + report.duplicates!.length === 1 ? "linha ficou" : "linhas ficaram"} de fora. O motivo de cada uma está no histórico.</p>}
        <div className="mt-5 flex flex-wrap justify-center gap-3">
          <ButtonLink href={t.home}>{t.see}</ButtonLink>
          <ButtonLink href="/admin/aquisicao/importacoes" variant="outline">Ver histórico</ButtonLink>
          <Button variant="outline" onClick={reset}>Importar outro arquivo</Button>
        </div>
      </Card>
    );
  }

  return (
    <div className="space-y-5">
      {error && <Alert tone="error">{error}</Alert>}
      {!sheet ? (
        <Card className="p-5 sm:p-6">
          <SheetDrop pdf note={reading ? "Lendo o arquivo…" : `PDF, Excel (.xlsx) ou CSV, até ${IMPORT_LIMIT} ${t.many} por vez`} onFile={(f) => void read(f)} />
          <p className="mt-4 text-sm text-neutral-600">
            <strong className="font-medium text-neutral-900">PDF:</strong> lista, ficha ou Cartão CNPJ, com texto (não foto). <strong className="font-medium text-neutral-900">Planilha:</strong> a primeira linha deve ter os títulos das colunas. Só o {t.name} é obrigatório.{" "}
            <button type="button" onClick={() => downloadCsv(t.file, t.template)} className="font-medium text-accent-700 hover:underline">Baixar modelo</button>
          </p>
        </Card>
      ) : (
        <>
          <Card className="animate-enter p-5 sm:p-6">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <h2 className="font-semibold text-navy-950">{sheet.pdf === "records" ? "Lido do PDF" : sheet.pdf ? "Colunas do PDF" : "Colunas da planilha"}</h2>
                <p className="break-words text-sm text-neutral-600">{sheet.name} · {rows.length.toLocaleString("pt-BR")} {sheet.pdf ? noun(rows.length) : rows.length === 1 ? "linha" : "linhas"}</p>
              </div>
              <Button variant="ghost" size="sm" onClick={reset}>Trocar</Button>
            </div>
            {sheet.pdf !== "records" && <div className="mt-4 grid gap-4 sm:grid-cols-2">
              {t.fields.map((f) => (
                <Field key={f.id} label={f.id === "company_name" ? `${f.label} (obrigatório)` : f.label} htmlFor={`col-${f.id}`} error={f.id === "company_name" && columns.company_name === undefined ? `Escolha a coluna com o ${t.name}` : undefined}>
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
            </div>}
          </Card>
          {sheet.pdf && <PdfPreview key={sheet.run} rows={read0.filter((r) => !removed.includes(r.line))} edits={edits} fields={t.fields} one={t.one} disabled={pending}
            onEdit={(line, field, value) => { setReport(null); setEdits((e) => ({ ...e, [line]: { ...e[line], [field]: value } })); }}
            onRemove={(line) => { setReport(null); setRemoved((r) => [...r, line]); }} />}
          <Card className="animate-enter p-5 sm:p-6">
            <h2 className="font-semibold text-navy-950">{t.all}</h2>
            <p className="text-sm text-neutral-600">{audience === "buyer" ? "Origem e segmento valem" : "A origem vale"} só onde o arquivo não informar.</p>
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <Field label="Origem" htmlFor="source">
                <Input id="source" list="lead-sources" maxLength={80} placeholder="Lista antiga" value={defaults.source} onChange={(e) => change({ source: e.target.value })} />
                <datalist id="lead-sources">{[...new Set([...sources, ...LEAD_SOURCES])].map((s) => <option key={s} value={s} />)}</datalist>
              </Field>
              {audience === "buyer" && <Field label="Segmento" htmlFor="segment_id">
                <Select id="segment_id" value={defaults.segment_id} onChange={(e) => change({ segment_id: e.target.value })}>
                  <option value="">Não informado</option>{segments.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                </Select>
              </Field>}
              <Field label="Responsável" htmlFor="owner_id">
                <Select id="owner_id" value={defaults.owner_id} onChange={(e) => change({ owner_id: e.target.value })}>
                  <option value="">Sem responsável</option>{team.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                </Select>
              </Field>
              <OriginInputs value={defaults} err={err} tags={tags} onChange={change} />
            </div>
          </Card>

          {rows.length > IMPORT_LIMIT ? (
            <Alert tone="warning">O arquivo tem {rows.length.toLocaleString("pt-BR")} {sheet.pdf ? t.many : "linhas"} e o limite é {IMPORT_LIMIT} por vez. Divida em arquivos menores.</Alert>
          ) : !report ? (
            <Button size="lg" className="w-full sm:w-auto" disabled={pending || columns.company_name === undefined || !rows.length} onClick={() => send(false)}>{pending ? "Conferindo…" : `Conferir ${t.many}`}</Button>
          ) : (
            // Leva a tela até o resultado, que aparece abaixo do que estava à vista.
            <Card ref={showResult} className="animate-enter scroll-mt-20 p-5 sm:p-6">
              {report.before && <Alert tone="warning" className="mb-4">Este mesmo arquivo já foi importado em {report.before}.</Alert>}
              <p role="status" className="text-lg font-semibold text-navy-950">
                {report.ready ? <><RollingNumber value={report.ready} /> {noun(report.ready)} {report.ready === 1 ? "pronta" : "prontas"} para cadastrar</> : `Nenhuma ${t.one} nova para cadastrar`}
              </p>
              <Issues title="Não serão cadastradas: precisam de correção" items={report.problems!} />
              <Issues title="Não serão cadastradas: repetidas" items={report.duplicates!} />
              <Issues title="Serão cadastradas, com um aviso" items={report.warnings!} />
              <div className="mt-5 flex flex-wrap gap-3">
                {report.ready! > 0 && <Button size="lg" disabled={pending} onClick={() => send(true)}>{pending ? "Cadastrando…" : `Cadastrar ${report.ready} ${noun(report.ready!)}`}</Button>}
                <Button size="lg" variant="outline" disabled={pending} onClick={reset}>Escolher outro arquivo</Button>
              </div>
            </Card>
          )}
        </>
      )}
    </div>
  );
}

const PREVIEW = 20;
/** O que foi lido do PDF, para conferir e corrigir antes de cadastrar. */
function PdfPreview({ rows, edits, fields, one, disabled, onEdit, onRemove }: {
  rows: ImportRow[]; edits: Record<number, ImportRow["values"]>; fields: readonly SheetField<ImportField>[]; one: string; disabled: boolean;
  onEdit: (line: number, field: ImportField, value: string) => void; onRemove: (line: number) => void;
}) {
  const [open, setOpen] = useState<number | null>(rows.length === 1 ? rows[0]!.line : null);
  const [all, setAll] = useState(false);
  // O nome vem primeiro, na ordem em que a pessoa confere.
  const ordered = [...fields].sort((a, b) => Number(b.id === "company_name") - Number(a.id === "company_name"));
  return (
    <Card className="animate-enter p-5 sm:p-6">
      <h2 className="font-semibold text-navy-950">Confira o que foi lido</h2>
      <p className="text-sm text-neutral-600">A leitura de PDF pode trocar algum dado. Toque em uma {one} para corrigir ou tirar da lista.</p>
      <ul className="mt-4 divide-y divide-neutral-200 rounded-2xl border border-neutral-200">
        {(all ? rows : rows.slice(0, PREVIEW)).map((r) => {
          const v = { ...r.values, ...edits[r.line] }, shown = open === r.line;
          return (
            <li key={r.line}>
              <button type="button" aria-expanded={shown} onClick={() => setOpen(shown ? null : r.line)} className="flex w-full items-center gap-3 rounded-2xl px-4 py-3 text-left transition hover:bg-neutral-50">
                <span aria-hidden className="grid h-8 min-w-8 place-items-center rounded-lg bg-neutral-100 px-1.5 text-xs font-semibold tabular-nums text-neutral-700">{r.line}</span>
                <span className="min-w-0 flex-1">
                  <span className={v.company_name?.trim() ? "block break-words font-medium text-neutral-900" : "block font-medium text-amber-800"}>{v.company_name?.trim() || "Falta o nome"}</span>
                  <span className="block break-words text-sm text-neutral-600">{[v.document && formatDocument(v.document), (v.whatsapp || v.phone) && formatPhone((v.whatsapp || v.phone)!), v.email, [v.city, v.state].filter(Boolean).join(" / ")].filter(Boolean).join(" · ") || "Sem CNPJ nem contato"}</span>
                </span>
                <ChevronDown aria-hidden className={`h-5 w-5 shrink-0 text-neutral-500 transition-transform ${shown ? "rotate-180" : ""}`} />
              </button>
              {shown && (
                <div className="animate-enter px-4 pb-4 pt-1">
                  <div className="grid gap-4 sm:grid-cols-2">
                    {ordered.map((f) => <Field key={f.id} label={f.label} htmlFor={`pdf-${r.line}-${f.id}`}><Input id={`pdf-${r.line}-${f.id}`} value={v[f.id] ?? ""} maxLength={500} disabled={disabled} autoComplete="off" onChange={(e) => onEdit(r.line, f.id, e.target.value)} /></Field>)}
                  </div>
                  <Button variant="outline" size="sm" className="mt-4" disabled={disabled} onClick={() => { setOpen(null); onRemove(r.line); }}>Tirar da lista</Button>
                </div>
              )}
            </li>
          );
        })}
        {!rows.length && <li className="px-4 py-6 text-center text-sm text-neutral-600">Nada na lista. Escolha outro arquivo.</li>}
      </ul>
      {rows.length > PREVIEW && !all && <Button variant="ghost" size="sm" className="mt-3" onClick={() => setAll(true)}>Mostrar todas ({rows.length.toLocaleString("pt-BR")})</Button>}
    </Card>
  );
}
