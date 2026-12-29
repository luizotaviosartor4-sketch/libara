"use client";

import { useState, useTransition } from "react";
import { Alert, Button, ButtonLink, Card, Field, Input, RollingNumber, Select } from "@/components/ui";
import { ShelfScene } from "@/components/ui/shelf-scene";
import { buildRows } from "@/lib/crm/import";
import { cleanProduct, guessProductColumns, parseMarkup, priceFrom, PRODUCT_FIELDS, PRODUCT_IMPORT_LIMIT, PRODUCT_TEMPLATE, unclearPrice, type ProductColumns, type ProductField } from "@/lib/product-import";
import { formatQty, unitLabel } from "@/lib/products";
import { cn, formatBRL } from "@/lib/utils/format";
import type { Option } from "../../aquisicao/options";
import { ColumnSelect, downloadCsv, Issues, readSheetFile, sheetError, SheetDrop, showResult, type SheetData } from "../../sheet-import";
import { importProductsAction, type ProductImportOptions, type ProductImportResult } from "./actions";

const PDF_TABLE = { nameField: "name", empty: "Não encontrei uma tabela com os títulos das colunas neste PDF (nome do produto e preço, por exemplo). Peça a lista em Excel." };
const START: ProductImportOptions = { supplier_id: "", category_id: "", markup: "", stock: false };
const plural = (n: number, one: string, many: string) => (n === 1 ? one : many);

export function ImportProducts({ categories, suppliers, canStock }: { categories: Option[]; suppliers: Option[]; canStock: boolean }) {
  const [sheet, setSheet] = useState<SheetData | null>(null);
  const [columns, setColumns] = useState<ProductColumns>({});
  /** Faltou o nome ou o preço ao abrir: as colunas já começam abertas. */
  const [incomplete, setIncomplete] = useState(false);
  /** Colunas achadas ao abrir: aparecem primeiro. Não muda enquanto a pessoa ajusta. */
  const [found, setFound] = useState<ProductField[]>([]);
  /** Coluna de preço que não diz se é venda ou custo, e a resposta da pessoa. */
  const [unclear, setUnclear] = useState<number | null>(null);
  const [meaning, setMeaning] = useState<"base_price" | "cost" | null>(null);
  const [options, setOptions] = useState(START);
  const [report, setReport] = useState<ProductImportResult | null>(null);
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  const rows = sheet ? buildRows(sheet.rows, sheet.header, columns, cleanProduct) : [];
  const set = (next: Partial<ProductImportOptions>) => { setReport(null); setError(""); setOptions({ ...options, ...next }); };
  const reset = () => { setSheet(null); setReport(null); setError(""); setOptions(START); };

  const markup = parseMarkup(options.markup), badMarkup = Number.isNaN(markup);
  const needsMarkup = columns.base_price === undefined && columns.cost !== undefined;
  const asking = unclear !== null && meaning === null;
  const missing = columns.name === undefined ? "Escolha a coluna com o nome do produto."
    : asking ? "Diga de quem é o preço da lista."
    : columns.base_price === undefined && columns.cost === undefined ? "Escolha a coluna com o preço ou com o custo."
    : badMarkup || (needsMarkup && markup === null) ? "Informe quanto somar ao custo." : null;

  async function read(file: File | undefined) {
    if (!file) return;
    reset();
    try {
      const next = await readSheetFile(file, PRODUCT_FIELDS, true, PDF_TABLE);
      const map = guessProductColumns(next.rows, next.header), doubt = unclearPrice(next.rows[next.header]!, map);
      setSheet(next); setColumns(map); setUnclear(doubt ? map.base_price! : null); setMeaning(null);
      setIncomplete(map.name === undefined || (map.base_price === undefined && map.cost === undefined));
      setFound(["name", "base_price", "cost", ...(Object.keys(map) as ProductField[])]);
    } catch (e) { setError(sheetError(e)); }
  }
  function answer(kind: "base_price" | "cost") {
    setReport(null); setMeaning(kind);
    setColumns(({ base_price: _b, cost: _c, ...rest }) => ({ ...rest, [kind]: unclear! }));
  }
  function send(save: boolean) {
    setError("");
    start(async () => {
      const result = await importProductsAction({ rows, ...options }, save).catch((): ProductImportResult => ({ error: "Sem conexão. Confira em Produtos antes de tentar de novo." }));
      start(() => { if (result.error) setError(result.error); else setReport(result); });
    });
  }
  const picker = (f: (typeof PRODUCT_FIELDS)[number]) => (
    <ColumnSelect key={f.id} id={f.id} label={f.id === "name" ? `${f.label} (obrigatório)` : f.label} sheet={sheet!} value={columns[f.id]} disabled={pending}
      error={f.id === "name" && columns.name === undefined ? "Escolha a coluna com o nome" : undefined}
      onPick={(c) => {
        setReport(null);
        // Escolheu à mão a coluna de preço ou de custo: a pergunta já está respondida.
        if (f.id === "base_price" || f.id === "cost") setUnclear(null);
        setColumns(({ [f.id]: _old, ...rest }) => (c === undefined ? rest : { ...rest, [f.id]: c }));
      }} />
  );
  const used = PRODUCT_FIELDS.filter((f) => columns[f.id] !== undefined);

  if (report?.imported) {
    return (
      <Card className="overflow-hidden px-6 pb-9 pt-7 text-center">
        <ShelfScene className="mx-auto w-52" />
        <p role="status" className="mt-4 text-xl font-semibold text-navy-950"><RollingNumber value={report.ready!} /> {plural(report.ready!, "produto cadastrado", "produtos cadastrados")}</p>
        <p className="mx-auto mt-1.5 max-w-sm text-sm text-neutral-600">Agora faltam as fotos: abra cada produto e adicione.{options.stock ? "" : " O estoque está zerado; dê entrada quando a mercadoria chegar."}</p>
        <div className="mt-5 flex flex-wrap justify-center gap-3">
          <ButtonLink href="/admin/produtos?mostrar=sem-foto">Colocar as fotos</ButtonLink>
          <Button variant="outline" onClick={reset}>Importar outra lista</Button>
        </div>
      </Card>
    );
  }
  if (!sheet) {
    return (
      <div className="space-y-5">
        {error && <Alert tone="error">{error}</Alert>}
        <Card className="p-5 sm:p-6">
          <SheetDrop pdf note={`Excel (.xlsx), CSV ou PDF, até ${PRODUCT_IMPORT_LIMIT} produtos por vez`} onFile={(f) => void read(f)} />
          <p className="mt-4 text-sm text-neutral-600">
            A lista precisa ter o nome do produto e o preço ou o custo, com os títulos em cima das colunas. As fotos entram depois.{" "}
            <button type="button" onClick={() => downloadCsv("modelo-produtos-libara.csv", PRODUCT_TEMPLATE)} className="hit font-medium text-accent-700 hover:underline">Baixar modelo</button>
          </p>
        </Card>
      </div>
    );
  }
  return (
    <div className="space-y-5">
      <Card className="animate-enter p-5 sm:p-6">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="font-semibold text-navy-950">Colunas da lista</h2>
            <p className="break-words text-sm text-neutral-600">{sheet.name} · {rows.length.toLocaleString("pt-BR")} {plural(rows.length, "linha", "linhas")}</p>
          </div>
          <Button variant="ghost" size="sm" disabled={pending} onClick={reset}>Trocar</Button>
        </div>
        {unclear !== null && (
          <fieldset className="mt-4 rounded-2xl bg-accent-50 p-4" disabled={pending}>
            <legend className="float-left w-full font-semibold text-navy-950">O preço desta lista é:</legend>
            <p className="clear-both text-sm text-neutral-700">Coluna “{sheet.rows[sheet.header]![unclear]!.trim()}”. Na lista de um fornecedor, é o que vocês pagam.</p>
            <div className="mt-3 grid gap-2.5 sm:grid-cols-2">
              {([["cost", "O que a LIBARA paga", "Vira o custo. O preço de venda sai da conta abaixo."], ["base_price", "O que o lojista paga", "Vira o preço de venda na loja."]] as const).map(([id, title, text]) => (
                <label key={id} className={cn("cursor-pointer rounded-xl border-2 bg-white p-3.5 transition focus-within:ring-2 focus-within:ring-accent-600 active:scale-[0.98]", meaning === id ? "border-accent-600" : "border-neutral-200")}>
                  <input type="radio" name="preco" value={id} checked={meaning === id} onChange={() => answer(id)} className="sr-only" />
                  <span className="block font-semibold text-navy-950">{title}</span><span className="mt-0.5 block text-sm text-neutral-600">{text}</span>
                </label>
              ))}
            </div>
          </fieldset>
        )}
        {/* Achou nome e preço: as colunas ficam recolhidas, com o resumo à vista. */}
        <details open={incomplete} className="mt-4 rounded-2xl bg-neutral-50 px-4 py-3">
          <summary className="min-h-10 cursor-pointer text-sm text-neutral-700"><span className="font-medium text-navy-950">{incomplete ? "Escolha as colunas" : "Ajustar colunas"}</span>
            {used.length > 0 && <span className="mt-0.5 block break-words">Achei: {used.map((f) => (asking && f.id === "base_price" ? "Preço" : f.label.replace(/ \(.*/, ""))).join(", ")}</span>}</summary>
          <div className="mt-3 grid gap-4 pb-1 sm:grid-cols-2">
            {[...PRODUCT_FIELDS.filter((f) => found.includes(f.id)), ...PRODUCT_FIELDS.filter((f) => !found.includes(f.id))].filter((f) => !(asking && (f.id === "base_price" || f.id === "cost"))).map(picker)}
          </div>
        </details>
      </Card>
      <Card className="animate-enter p-5 sm:p-6">
        <h2 className="font-semibold text-navy-950">Para todos os produtos</h2>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          {columns.cost !== undefined && (
            <Field label={needsMarkup ? "Somar ao custo (%, obrigatório)" : "Somar ao custo, onde faltar o preço (%)"} htmlFor="markup" className="sm:col-span-2" error={badMarkup ? "Use um número de 0 a 1.000" : undefined}
              hint={markup !== null && !badMarkup ? `Custo de R$ 10,00 vira preço de ${formatBRL(priceFrom(10, markup))}.` : "É o que forma o preço de venda. Exemplo: 50"}>
              <Input id="markup" inputMode="decimal" placeholder="50" value={options.markup} disabled={pending} aria-invalid={badMarkup} onChange={(e) => set({ markup: e.target.value })} />
            </Field>
          )}
          <Field label="Categoria, onde a lista não informar" htmlFor="category_id">
            <Select id="category_id" value={options.category_id} disabled={pending} onChange={(e) => set({ category_id: e.target.value })}>
              <option value="">Sem categoria</option>{categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </Select>
          </Field>
          {suppliers.length > 0 && (
            <Field label="Fornecedor" htmlFor="supplier_id">
              <Select id="supplier_id" value={options.supplier_id} disabled={pending} onChange={(e) => set({ supplier_id: e.target.value })}>
                <option value="">Não informado</option>{suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </Select>
            </Field>
          )}
        </div>
        {canStock && columns.stock !== undefined && (
          <label className="mt-4 flex cursor-pointer items-start gap-3 rounded-2xl bg-neutral-50 p-4">
            <input type="checkbox" checked={options.stock} disabled={pending} onChange={(e) => set({ stock: e.target.checked })} className="mt-0.5 h-5 w-5 shrink-0 accent-accent-600" />
            <span><span className="block font-medium text-navy-950">Lançar a quantidade no estoque da LIBARA</span>
              <span className="mt-0.5 block text-sm text-neutral-600">Marque só se a mercadoria já está com vocês. Estoque do fornecedor não conta.</span></span>
          </label>
        )}
      </Card>
      {error && <Alert tone="error">{error}</Alert>}
      {rows.length > PRODUCT_IMPORT_LIMIT ? (
        <Alert tone="warning">A lista tem {rows.length.toLocaleString("pt-BR")} linhas e o limite é {PRODUCT_IMPORT_LIMIT} por vez. Divida em arquivos menores.</Alert>
      ) : !report ? (
        <div>
          <Button size="lg" className="w-full sm:w-auto" disabled={pending || missing !== null || !rows.length} onClick={() => send(false)}>{pending ? "Conferindo…" : "Conferir produtos"}</Button>
          {missing && <p className="mt-2 text-sm text-neutral-600">{missing}</p>}
        </div>
      ) : (
        <Card ref={showResult} className="animate-enter scroll-mt-20 p-5 sm:p-6">
          <p role="status" className="text-lg font-semibold text-navy-950">
            {report.ready ? <><RollingNumber value={report.ready} /> {plural(report.ready, "produto pronto", "produtos prontos")} para cadastrar</> : "Nenhum produto novo para cadastrar"}
          </p>
          {report.preview!.length > 0 && (
            <div className="mt-3">
              <p className="text-sm text-neutral-600">{report.ready! > report.preview!.length ? `Confira os ${report.preview!.length} primeiros:` : "Vai ficar assim:"}</p>
              <ul className="mt-1 divide-y divide-neutral-200">
                {report.preview!.map((p) => (
                  <li key={p.line} className="flex items-start justify-between gap-4 py-2.5 text-sm">
                    <span className="min-w-0 break-words font-medium text-navy-950">{p.name}{p.stock > 0 && <span className="block font-normal text-neutral-600">{formatQty(p.stock, p.unit)} no estoque</span>}</span>
                    <span className="shrink-0 text-right tabular-nums"><span className="font-semibold text-navy-950">{formatBRL(p.price)}</span> / {unitLabel(p.unit)}{p.cost !== null && <span className="block text-neutral-600">custo {formatBRL(p.cost)}</span>}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
          {report.newCategories!.length > 0 && <p className="mt-3 break-words rounded-2xl bg-accent-50 px-4 py-3 text-sm text-neutral-800"><b className="font-semibold">Categorias que serão criadas:</b> {report.newCategories!.join(", ")}</p>}
          <Issues title="Não serão cadastrados: precisam de correção" items={report.problems!} />
          <Issues title="Não serão cadastrados: repetidos" items={report.duplicates!} />
          <Issues title="Serão cadastrados, com um aviso" items={report.warnings!} />
          <div className="mt-5 flex flex-wrap gap-3">
            {report.ready! > 0 && <Button size="lg" disabled={pending} onClick={() => send(true)}>{pending ? "Cadastrando…" : `Cadastrar ${report.ready} ${plural(report.ready!, "produto", "produtos")}`}</Button>}
            <Button size="lg" variant="outline" disabled={pending} onClick={reset}>Escolher outra lista</Button>
          </div>
        </Card>
      )}
    </div>
  );
}
