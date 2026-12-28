/** Leitura de planilhas de leads (sem acesso ao banco nem ao navegador: testável). */

export const IMPORT_LIMIT = 500;

/** Campos aceitos e os títulos de coluna reconhecidos sozinhos (sem acento, em minúsculas). */
export const IMPORT_FIELDS = [
  { id: "company_name", label: "Nome da loja", titles: ["nome da loja", "loja", "empresa", "nome da empresa", "razao social", "nome fantasia", "fantasia", "cliente", "nome"] },
  { id: "document", label: "CNPJ", titles: ["cnpj", "cnpj/cpf", "cpf/cnpj", "cnpj ou cpf", "cpf ou cnpj", "documento"] },
  { id: "contact_name", label: "Responsável pela compra", titles: ["responsavel pela compra", "contato", "nome do contato", "responsavel", "comprador", "pessoa de contato"] },
  { id: "whatsapp", label: "WhatsApp", titles: ["whatsapp", "whats", "zap", "wpp", "celular"] },
  { id: "phone", label: "Telefone", titles: ["telefone", "fone", "tel", "telefone fixo"] },
  { id: "email", label: "E-mail", titles: ["e-mail", "email", "e mail"] },
  { id: "city", label: "Cidade", titles: ["cidade", "municipio"] },
  { id: "state", label: "Estado (UF)", titles: ["estado", "uf", "estado (uf)"] },
  { id: "segment", label: "Segmento", titles: ["segmento", "ramo", "setor", "categoria"] },
  { id: "products_sold", label: "Produtos comercializados", titles: ["produtos comercializados", "produtos", "o que vende"] },
  { id: "purchase_potential", label: "Potencial por mês (R$)", titles: ["potencial por mes (r$)", "potencial", "potencial de compra", "potencial de compra por mes", "valor"] },
  { id: "rating", label: "Classificação (A, B ou C)", titles: ["classificacao (a, b ou c)", "classificacao", "classe", "abc"] },
  { id: "source", label: "Origem", titles: ["origem", "como conheceu", "fonte"] },
  { id: "notes", label: "Observações", titles: ["observacoes", "observacao", "obs", "anotacoes", "notas"] },
] as const;
/** Planilha de empresas que podem ter estoque para vender. */
export const SUPPLIER_IMPORT_FIELDS = [
  ...IMPORT_FIELDS.filter((f) => !["segment", "products_sold", "purchase_potential", "rating", "company_name", "contact_name"].includes(f.id)),
  { id: "company_name", label: "Nome da empresa", titles: ["nome da empresa", "empresa", "fornecedor", "razao social", "nome fantasia", "fantasia", "nome"] },
  { id: "contact_name", label: "Com quem falar", titles: ["com quem falar", "contato", "nome do contato", "responsavel", "pessoa de contato"] },
  { id: "products", label: "O que ela tem em estoque", titles: ["o que ela tem em estoque", "estoque", "produtos", "produto", "mercadoria"] },
] as const satisfies readonly { id: string; label: string; titles: readonly string[] }[];
export type ImportField = (typeof IMPORT_FIELDS)[number]["id"] | "products";
export type ImportRow = { line: number; values: Partial<Record<ImportField, string>> };

export const plain = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\s+/g, " ").trim();

/** Texto do arquivo CSV: UTF-8 ou, se não for, o padrão antigo do Excel no Windows. */
export function decodeText(bytes: Uint8Array): string {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder("windows-1252").decode(bytes);
  }
}

/** CSV com aspas, quebras de linha dentro do campo e separador ; , ou tabulação. */
export function parseCsv(text: string): string[][] {
  const src = text.replace(/^\uFEFF/, "").replace(/^sep=.\r?\n/i, "");
  const first = src.slice(0, src.search(/\r?\n|$/)).replace(/"[^"]*"/g, "");
  const sep = [";", "\t", ","].map((c) => ({ c, n: first.split(c).length })).sort((a, b) => b.n - a.n)[0]!.c;
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < src.length; i++) {
    const ch = src[i]!;
    if (quoted) {
      if (ch !== '"') cell += ch;
      else if (src[i + 1] === '"') { cell += '"'; i++; }
      else quoted = false;
    } else if (ch === '"' && !cell.trim()) { quoted = true; cell = ""; }
    else if (ch === sep) { row.push(cell); cell = ""; }
    else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && src[i + 1] === "\n") i++;
      row.push(cell); rows.push(row); row = []; cell = "";
    } else cell += ch;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows;
}

/** Célula do Excel → texto. Números sem notação científica nem ponto de milhar. */
export function cellText(value: unknown): string {
  if (value === null || value === undefined) return "";
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  if (typeof value === "number") return value.toLocaleString("en-US", { useGrouping: false, maximumFractionDigits: 2 });
  return String(value).trim();
}

export type SheetField<T extends string = string> = { id: T; label: string; titles: readonly string[] };

/** Primeira linha com pelo menos dois títulos preenchidos (ignora linhas de enfeite no topo). */
export function findHeader(rows: string[][], fields: readonly SheetField[] = IMPORT_FIELDS): number {
  const known = new Set(fields.flatMap((f) => f.titles));
  const byTitle = rows.slice(0, 10).findIndex((r) => r.some((c) => known.has(plain(c))) && r.filter((c) => c.trim()).length > 1);
  if (byTitle >= 0) return byTitle;
  return Math.max(0, rows.findIndex((r) => r.some((c) => c.trim())));
}

/** Liga cada campo a uma coluna pelo título. Cada coluna é usada uma vez. */
export function guessColumns(header: string[]): Partial<Record<ImportField, number>>;
export function guessColumns<T extends string>(header: string[], fields: readonly SheetField<T>[]): Partial<Record<T, number>>;
export function guessColumns(header: string[], fields: readonly SheetField[] = IMPORT_FIELDS): Partial<Record<string, number>> {
  const titles = header.map(plain);
  const used = new Set<number>();
  const map: Partial<Record<string, number>> = {};
  // Primeiro os títulos mais específicos de todos os campos, depois os genéricos.
  const depth = Math.max(...fields.map((f) => f.titles.length));
  for (let rank = 0; rank < depth; rank++) {
    for (const f of fields) {
      const title = f.titles[rank];
      if (map[f.id] !== undefined || !title) continue;
      const col = titles.findIndex((t, i) => !used.has(i) && t === title);
      if (col >= 0) { map[f.id] = col; used.add(col); }
    }
  }
  return map;
}

export const STATES: Record<string, string> = {
  acre: "AC", alagoas: "AL", amapa: "AP", amazonas: "AM", bahia: "BA", ceara: "CE", "distrito federal": "DF", "espirito santo": "ES", goias: "GO",
  maranhao: "MA", "mato grosso": "MT", "mato grosso do sul": "MS", "minas gerais": "MG", para: "PA", paraiba: "PB", parana: "PR", pernambuco: "PE", piaui: "PI",
  "rio de janeiro": "RJ", "rio grande do norte": "RN", "rio grande do sul": "RS", rondonia: "RO", roraima: "RR", "santa catarina": "SC", "sao paulo": "SP", sergipe: "SE", tocantins: "TO",
};

/** Ajustes seguros, que não mudam a informação: +55, "São Paulo" → SP, "classe a" → A. */
export function cleanValue(field: ImportField, value: string): string {
  const v = value.trim();
  if (field === "whatsapp" || field === "phone") {
    const d = v.replace(/\D/g, "").replace(/^0+/, "");
    return d.length > 11 && d.startsWith("55") ? d.slice(2) : d;
  }
  // O Excel guarda o CNPJ como número e perde os zeros da frente.
  if (field === "document") { const d = v.replace(/\D/g, ""); return d.length > 11 && d.length < 14 ? d.padStart(14, "0") : d; }
  if (field === "state") return STATES[plain(v)] ?? v.toUpperCase();
  if (field === "rating") return v.toUpperCase().replace(/^CLASSE\s+/, "");
  return v;
}

export type SheetRow<T extends string = string> = { line: number; values: Partial<Record<T, string>> };
export function buildRows(rows: string[][], header: number, columns: Partial<Record<ImportField, number>>): ImportRow[];
export function buildRows<T extends string>(rows: string[][], header: number, columns: Partial<Record<T, number>>, clean: (field: T, value: string) => string): SheetRow<T>[];
export function buildRows(rows: string[][], header: number, columns: Partial<Record<string, number>>, clean: (field: never, value: string) => string = cleanValue): SheetRow[] {
  const mapped = Object.entries(columns) as [never, number][];
  return rows.slice(header + 1).flatMap((cells, i) => {
    const values = Object.fromEntries(mapped.map(([f, c]) => [f, clean(f, cells[c] ?? "")]).filter(([, v]) => v));
    return Object.keys(values).length ? [{ line: header + i + 2, values }] : [];
  });
}

export const TEMPLATE = [
  IMPORT_FIELDS.map((f) => f.label).join(";"),
  "",
].join("\r\n");
export const SUPPLIER_TEMPLATE = ["company_name", "document", "contact_name", "whatsapp", "phone", "email", "city", "state", "products", "source", "notes"]
  .map((id) => SUPPLIER_IMPORT_FIELDS.find((f) => f.id === id)!.label).join(";") + "\r\n";

/** Texto seguro para CSV: aspas dobradas, e nada que o Excel trate como fórmula. */
export const csvCell = (v: string | number) => { const s = String(v); return `"${(/^[=+\-@\t\r]/.test(s) && typeof v === "string" ? `'${s}` : s).replace(/"/g, '""')}"`; };
export const csv = (rows: (string | number)[][]) => rows.map((r) => r.map(csvCell).join(";")).join("\r\n");
