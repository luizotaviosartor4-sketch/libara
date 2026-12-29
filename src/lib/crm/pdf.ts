/** Leitura de fornecedores e lojas em PDF: do texto com posição na página até linhas de planilha. Sem navegador nem banco: testável. */
import { plain } from "./import";
import { UF } from "../validation/uf";

/** Pedaço de texto na página. `y` cresce para cima, como no PDF. */
export type PdfText = { text: string; x: number; y: number; w: number; h: number };
type Part = { text: string; x: number; end: number };
type Cell = Part & { parts: Part[] };
type Line = { page: number; y: number; h: number; cells: Cell[] };
export type PdfRows = { rows: string[][]; /** "table": colunas do próprio arquivo; "records": fichas ou texto corrido */ kind: "table" | "records" };

const LABELS = {
  company_name: ["razao social", "nome empresarial", "nome da empresa", "empresa", "fornecedor", "nome da loja", "loja"],
  trade_name: ["titulo do estabelecimento (nome de fantasia)", "nome de fantasia", "nome fantasia", "fantasia"],
  document: ["cnpj", "cnpj/cpf", "cpf/cnpj", "cnpj/mf", "numero de inscricao", "cpf"],
  contact_name: ["com quem falar", "nome do contato", "pessoa de contato", "contato", "responsavel", "vendedor", "vendedora", "representante"],
  whatsapp: ["whatsapp", "whats", "zap", "wpp", "celular"],
  phone: ["telefone", "telefones", "fone", "tel", "tel.", "telefone fixo"],
  email: ["endereco eletronico", "e-mail", "email"],
  city: ["cidade", "municipio"],
  state: ["uf", "estado"],
  products: ["produtos disponiveis", "produtos", "o que fornece", "mercadoria", "mercadorias", "linha de produtos"],
} as const;
type Key = keyof typeof LABELS;
export type PdfRecord = Partial<Record<Key, string>>;
const KEYS = Object.keys(LABELS) as Key[];
/** Títulos das colunas geradas: os mesmos que a importação de planilha reconhece sozinha. */
const TITLES: Record<Key, string> = {
  company_name: "Nome da empresa", trade_name: "Nome de fantasia (PDF)", document: "CNPJ", contact_name: "Contato", whatsapp: "WhatsApp", phone: "Telefone",
  email: "E-mail", city: "Cidade", state: "UF", products: "Produtos",
};
const BY_LABEL = new Map<string, Key>(KEYS.flatMap((k) => LABELS[k].map((l) => [l, k] as const)));
const keyOf = (text: string) => BY_LABEL.get(plain(text).replace(/\s*:$/, ""));

/** Outros rótulos comuns de fichas e do Cartão CNPJ: nunca são o valor de um campo. */
const OTHER = new Set(["porte", "endereco", "logradouro", "numero", "complemento", "cep", "bairro", "bairro/distrito", "data de abertura", "inscricao estadual", "ie", "site", "website", "observacoes", "situacao cadastral", "natureza juridica", "pais"]);
const isLabel = (text: string) => Boolean(keyOf(text)) || OTHER.has(plain(text).replace(/\s*:$/, ""));

const CNPJ = /\d{2}\.?\d{3}\.?\d{3}\s?\/\s?\d{4}\s?-?\s?\d{2}/g, CPF = /\d{3}\.\d{3}\.\d{3}-\d{2}/g;
const EMAIL = /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g;
// Exige DDD entre parênteses ou o hífen do número: assim CEP, código e preço não viram telefone.
const PHONE = /(?:\+?55[\s.-]*)?(?:\(\s*0?\d{2}\s*\)[\s.-]*9?[\s.]?\d{4}[\s.-]?\d{4}|\b0?\d{2}[\s.-]+9?[\s.]?\d{4}[-.]\d{4})(?!\d)/g;
const PAGE_NOTE = /^(p[áa]g(ina|\.)?\s*)?\d+(\s*(de|\/)\s*\d+)?$/i;
const digits = (s: string) => s.replace(/\D/g, "");
const first = (s: string, re: RegExp) => s.match(re)?.[0];
const letters = (s: string) => (s.match(/\p{L}/gu) ?? []).length;

/** Largura aproximada de um trecho, para saber onde cada palavra de um texto começa. */
const size = (s: string) => [...s].reduce((n, c) => n + (/[\sijlftrI.,;:'()/-]/.test(c) ? 0.45 : /[mwMW@]/.test(c) ? 1.4 : /[A-ZÀ-Ú]/.test(c) ? 1.15 : 1), 0);
const slice = (p: Part, from: number, to: number): Part => { const unit = (p.end - p.x) / (size(p.text) || 1); return { text: p.text.slice(from, to), x: p.x + unit * size(p.text.slice(0, from)), end: p.x + unit * size(p.text.slice(0, to)) }; };

/** Junta os pedaços em linhas e, dentro da linha, em células separadas por um espaço largo. */
export function toLines(pages: PdfText[][]): Line[] {
  return pages.flatMap((items, page) => {
    const lines: { y: number; h: number; items: PdfText[] }[] = [];
    for (const it of items.filter((i) => i.text.trim()).sort((a, b) => b.y - a.y)) {
      const last = lines.at(-1);
      if (last && last.y - it.y <= 0.45 * Math.max(last.h, it.h)) { last.items.push(it); last.h = Math.max(last.h, it.h); }
      else lines.push({ y: it.y, h: it.h || 10, items: [it] });
    }
    return lines.map(({ y, h, items: list }) => {
      const cells: Cell[] = [];
      for (const it of list.sort((a, b) => a.x - b.x)) {
        const lead = it.text.length - it.text.trimStart().length, here = slice({ text: it.text, x: it.x, end: it.x + it.w }, lead, it.text.trimEnd().length);
        const prev = cells.at(-1), gap = prev ? it.x - prev.end : 0;
        if (prev && gap < 0.55 * h) { prev.text += (gap > 0.12 * h && !/\s$/.test(prev.text) && !/^\s/.test(it.text) ? " " : "") + it.text; prev.end = Math.max(prev.end, it.x + it.w); prev.parts.push(here); }
        else cells.push({ text: it.text, x: it.x, end: it.x + it.w, parts: [here] });
      }
      return { page, y, h, cells: cells.map((c) => ({ ...c, text: c.text.replace(/\s+/g, " ").trim() })).filter((c) => c.text) };
    }).filter((l) => l.cells.length);
  });
}
const lineText = (l: Line) => l.cells.map((c) => c.text).join("  ");

/** Limite entre colunas vizinhas: a faixa vazia mais larga entre os dois títulos, a que menos textos atravessam. */
function borders(header: (Part & { guess?: boolean })[], body: Part[]): number[] {
  return header.slice(1).map((h, i) => {
    // Com a posição do título só estimada, procura também embaixo dele.
    const left = header[i]!, guess = left.guess && h.guess, inside = body.filter((p) => p.end > left.x && p.x < h.end);
    const from = guess ? Math.max(left.x, Math.min(...inside.map((p) => p.end))) : left.end, to = Math.max(guess ? Math.min(h.end, Math.max(...inside.map((p) => p.x)) + 0.1) : h.x, from);
    const step = Math.max((to - from) / 200, 0.25), near = inside.filter((p) => p.end > from && p.x < to);
    let best = { cost: Infinity, size: 0, x: (from + to) / 2 }, run = { cost: -1, start: from };
    const close = (x: number) => { const size = x - run.start; if (run.cost >= 0 && (run.cost < best.cost || (run.cost === best.cost && size > best.size))) best = { cost: run.cost, size, x: (run.start + x) / 2 }; };
    for (let x = from; x <= to; x += step) {
      const cost = near.filter((p) => p.x < x - 0.1 && p.end > x + 0.1).length;
      if (cost !== run.cost) { close(x); run = { cost, start: x }; }
    }
    close(to);
    return best.x;
  });
}
/** Continuação de célula: "0001-" + "81" e e-mail quebrado grudam; o resto ganha um espaço. */
const glue = (a: string, b: string) => (!a ? b : (/\d[-/.]$/.test(a) && /^\d/.test(b)) || (/\d$/.test(a) && /^[-/]\d/.test(b)) || (a.includes("@") && !/\s/.test(b)) || (b.includes("@") && !/\s/.test(a) && /[._-]$/.test(a)) ? a + b : `${a} ${b}`);

function readTable(lines: Line[], titles: ReadonlySet<string>, nameTitles: ReadonlySet<string>): string[][] | null {
  // Títulos muito próximos chegam colados ("Contato WhatsApp"): separa quando cada pedaço é um título conhecido.
  const cut = (p: Part): (Part & { guess?: boolean })[] | null => {
    if (titles.has(plain(p.text))) return [p];
    for (let i = p.text.lastIndexOf(" "); i > 0; i = p.text.lastIndexOf(" ", i - 1)) {
      if (!titles.has(plain(p.text.slice(0, i)))) continue;
      const rest = cut(slice(p, i + 1, p.text.length));
      if (rest) return [slice(p, 0, i), ...rest].map((x) => ({ ...x, guess: true }));
    }
    return null;
  };
  const split = (l: Line) => l.cells.flatMap((c): (Part & { guess?: boolean })[] => {
    if (titles.has(plain(c.text))) return [c];
    const parts = c.parts.map(cut);
    return parts.every((p) => p !== null) ? parts.flat() : [c];
  });
  const known = (l: Line) => split(l).filter((c) => titles.has(plain(c.text))).length;
  const at = lines.findIndex((l) => known(l) >= 2 && split(l).some((c) => nameTitles.has(plain(c.text))));
  if (at < 0) return null;
  const header = split(lines[at]!), same = plain(lineText(lines[at]!)), body = lines.slice(at + 1).filter((l) => plain(lineText(l)) !== same && !PAGE_NOTE.test(lineText(l)));
  // Outra linha cheia de títulos: é uma ficha com os rótulos em cima dos valores, não uma tabela.
  if (!body.length || body.some((l) => known(l) >= 2)) return null;
  const nameCol = header.findIndex((c) => nameTitles.has(plain(c.text)));
  const edges = borders(header, body.flatMap((l) => l.cells.flatMap((c) => c.parts)));
  const grid = body.map((l) => {
    const cells = header.map(() => "");
    // Um pedaço que atravessa o limite traz duas colunas juntas: corta no espaço mais próximo do limite.
    const apart = (p: Part): Part[] => {
      const edge = edges.find((e) => e > p.x + 1 && e < p.end - 1), spots = edge === undefined ? [] : [...p.text.matchAll(/ /g)].map((m) => ({ i: m.index, off: Math.abs(slice(p, 0, m.index).end - edge) })).sort((a, b) => a.off - b.off);
      return spots[0] && spots[0].off < 1.2 * l.h ? [{ ...slice(p, 0, spots[0].i), end: edge! }, ...apart({ ...slice(p, spots[0].i + 1, p.text.length), x: edge! })] : [p];
    };
    for (const p of l.cells.flatMap((c) => c.parts.flatMap(apart).map((x, i, all) => ({ ...x, space: i > 0 && x.x - all[i - 1]!.end > 0.12 * l.h })))) {
      const mid = (p.x + p.end) / 2, i = edges.filter((e) => mid > e).length;
      cells[i] += (cells[i] && p.space ? " " : "") + p.text;
    }
    return { page: l.page, y: l.y, h: l.h, cells: cells.map((c) => c.replace(/\s+/g, " ").trim()) };
  });
  // Espaço entre as linhas de uma mesma célula: o menor que aparece dentro de uma coluna.
  const steps = header.flatMap((_, i) => { const col = grid.filter((g) => g.cells[i]); return col.slice(1).flatMap((g, n) => (g.page === col[n]!.page ? [(col[n]!.y - g.y) / g.h] : [])); }).filter((g) => g > 0.8);
  const wrap = Math.min(...steps), wrapped = wrap <= 1.6 && steps.some((g) => g > 1.12 * wrap);
  type Row = { page: number; top: number; bottom: number; h: number; cells: string[] };
  const join = (group: typeof grid): Row => ({ page: group[0]!.page, top: group[0]!.y, bottom: group.at(-1)!.y, h: group[0]!.h, cells: header.map((_, i) => group.reduce((text, g) => (g.cells[i] ? glue(text, g.cells[i]!) : text), "")) });
  let rows: Row[] = grid.map((g) => join([g]));
  if (wrapped) {
    const groups: (typeof grid)[] = [];
    grid.forEach((g) => {
      const group = groups.at(-1);
      // Junta quando alguma coluna continua; linhas no meio (célula centralizada) entram porque a coluna vizinha continua em volta delas.
      const goes = group && group[0]!.page === g.page && header.some((_, i) => g.cells[i] && group.some((o) => o.cells[i] && (o.y - g.y) / g.h <= 1.12 * wrap));
      const around = group && group[0]!.page === g.page && header.some((_, i) => {
        const above = group.findLast((o) => o.cells[i]), under = grid.find((o) => o.page === g.page && o.y < g.y && o.cells[i]);
        return above && under && (above.y - under.y) / g.h <= 1.12 * wrap;
      });
      if (goes || around) group!.push(g); else groups.push([g]);
    });
    const joined = groups.map(join);
    // Duas empresas na mesma linha: a tabela não tem células quebradas, só espaços irregulares.
    const mixed = joined.filter((r) => r.cells.some((c) => (c.match(CNPJ)?.length ?? 0) > 1 || (c.match(EMAIL)?.length ?? 0) > 1)).length;
    if (mixed <= joined.length * 0.1) rows = joined;
  }
  const gaps = rows.slice(1).flatMap((r, i) => (r.page === rows[i]!.page ? [rows[i]!.bottom - r.top] : [])).sort((a, b) => a - b), usual = gaps[Math.floor(gaps.length / 2)] ?? 0;
  const out: string[][] = [];
  let ended = -1;
  rows.forEach((r, i) => {
    const prev = rows[i - 1], near = prev?.page === r.page, filled = r.cells.filter(Boolean).length;
    if (ended === r.page) return;
    // Texto solto bem abaixo da tabela é rodapé.
    if (near && filled === 1 && prev.bottom - r.top > Math.max(2.5 * usual, 3 * r.h)) { ended = r.page; return; }
    const last = out.at(-1);
    if (last && near && !r.cells[nameCol]) r.cells.forEach((v, c) => { if (v) last[c] = glue(last[c]!, v); });
    else out.push(r.cells);
  });
  return out.length ? [header.map((c) => c.text), ...out] : null;
}

/** Aceita o valor só se ele tiver cara do campo; devolve limpo. */
function valueFor(key: Key, raw: string): string | undefined {
  const v = raw.replace(/^[\s:–-]+|[\s|;,–-]+$/g, "").trim();
  if (!v || /^\*+$/.test(v)) return undefined;
  if (key === "document") return first(v, CNPJ) ?? first(v, CPF) ?? (digits(v).length === 14 ? digits(v) : undefined);
  if (key === "phone" || key === "whatsapp") return first(v, PHONE) ?? ([10, 11].includes(digits(v).length) && !letters(v) ? digits(v) : undefined);
  if (key === "email") return first(v, EMAIL)?.toLowerCase();
  if (key === "state") return UF.find((u) => u === v.toUpperCase()) ?? (/^\p{L}[\p{L} ]{3,}$/u.test(v) ? v : undefined);
  return letters(v) >= 2 && v.length <= 500 ? v : undefined;
}
// Mesma quantidade de letras do original, para usar as posições encontradas.
const flat = (s: string) => [...s.normalize("NFC")].map((c) => { const p = c.normalize("NFD")[0]!.toLowerCase(); return p.length === c.length ? p : c; }).join("");
const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&");
const INLINE = new RegExp(`(?<![\\p{L}\\d/])(${[...BY_LABEL.keys()].sort((a, b) => b.length - a.length).map(escape).join("|")})\\s*:`, "gu");

function readLabels(lines: Line[]): PdfRecord[] {
  const records: PdfRecord[] = [];
  const set = (key: Key, value: string | undefined) => {
    if (!value) return;
    const current = records.at(-1), old = current?.[key];
    // Outro nome ou outro CNPJ: começou a ficha da próxima empresa.
    if (!current || (old && old !== value && (key === "company_name" || key === "document"))) records.push({ [key]: value });
    else if (!old) current[key] = value;
  };
  lines.forEach((l, n) => {
    const text = lineText(l).normalize("NFC"), found = [...flat(text).matchAll(INLINE)];
    const below = (x: number) => {
      const next = lines[n + 1];
      return next && next.page === l.page && l.y - next.y < 3 * Math.max(l.h, next.h) ? next.cells.filter((c) => Math.abs(c.x - x) < 1.5 * next.h && !isLabel(c.text))[0]?.text ?? "" : "";
    };
    if (found.length) {
      found.forEach((m, i) => {
        const key = BY_LABEL.get(m[1]!)!, rest = text.slice(m.index! + m[0].length, found[i + 1]?.index).trimStart().split(/ {2,}| \| /)[0]!;
        const cell = l.cells.find((c) => flat(c.text).replace(/\s*:$/, "") === m[1]);
        set(key, valueFor(key, rest) ?? (rest.trim() || !cell ? undefined : valueFor(key, below(cell.x))));
      });
      return;
    }
    l.cells.forEach((c, i) => {
      const key = keyOf(c.text);
      if (!key) return;
      const side = l.cells[i + 1], beside = side && !isLabel(side.text) ? valueFor(key, side.text) : undefined, under = valueFor(key, below(c.x));
      // Ficha de duas colunas (rótulo | valor) ou rótulo em cima do valor, como no Cartão CNPJ.
      set(key, l.cells.length === 2 && !(lines[n + 1] && lines[n + 1]!.h > 1.1 * l.h) ? beside ?? under : under ?? beside);
    });
  });
  return records.filter((r) => r.company_name || r.trade_name || r.document);
}

const clear = (s: string) => s.replace(CNPJ, " ").replace(CPF, " ").replace(EMAIL, " ").replace(PHONE, " ");
const title = (s: string) => s.replace(/^\s*(\d{1,3}\s*[.)–-]|[•·▪●*–-])\s*/, "").replace(/\b(cnpj|cpf|whatsapp|whats|zap|telefones?|tel|fone|celular|cel|e-?mail)\b\s*[.:]*/gi, " ").split(/ {2,}| [|–-] |[;|]/).map((p) => p.replace(/^[\s:,.–-]+|[\s:,–-]+$/g, "")).find((p) => letters(p) >= 3)?.slice(0, 160);
function contactsIn(text: string): PdfRecord {
  const noDoc = text.replace(CNPJ, " ").replace(CPF, " "), r: PdfRecord = {};
  const doc = first(text, CNPJ), email = first(text, EMAIL)?.toLowerCase();
  if (doc) r.document = doc;
  if (email) r.email = email;
  for (const m of noDoc.matchAll(PHONE)) {
    // Só chama de WhatsApp o que o arquivo diz que é.
    const key = /(whats|zap|wpp)[^\d(]*$/i.test(noDoc.slice(0, m.index)) ? "whatsapp" : "phone";
    r[key] ??= m[0].trim();
  }
  const place = text.match(new RegExp(`(\\p{Lu}[\\p{L}'. ]{2,40}?)\\s*[-/–]\\s*(${UF.join("|")})(?![\\p{L}\\d])`, "u"));
  if (place) { r.city = place[1]!.trim(); r.state = place[2]!; }
  return r;
}
const ADDRESS = /^\s*(rua|r\.|av\.?|avenida|rod\.?|rodovia|estrada|travessa|alameda|pra[çc]a|bairro|cep|endere[çc]o|cidade)(?![\p{L}])/iu;
const hasContact = (r: PdfRecord) => Boolean(r.document || r.email || r.phone || r.whatsapp);

/** Texto corrido: cada bloco com CNPJ, telefone ou e-mail é uma empresa, e o nome é o que vem antes. */
function readBlocks(lines: Line[]): PdfRecord[] {
  const blocks: Line[][] = [];
  lines.forEach((l, i) => {
    const prev = lines[i - 1];
    if (!prev || prev.page !== l.page || prev.y - l.y > 1.9 * Math.max(prev.h, l.h)) blocks.push([l]); else blocks.at(-1)!.push(l);
  });
  const records: PdfRecord[] = [];
  let heading: string | undefined;
  for (const block of blocks) {
    const texts = block.map(lineText).filter((t) => !PAGE_NOTE.test(t));
    const own = texts.filter((t) => hasContact(contactsIn(t)) && title(clear(t)));
    if (own.length >= 2 && own.length >= texts.length / 2) { for (const t of own) records.push({ ...contactsIn(t), company_name: title(clear(t)) }); heading = undefined; continue; }
    const found = contactsIn(texts.join("  ")), name = texts.filter((t) => !ADDRESS.test(t)).map((t) => title(clear(t))).find(Boolean);
    const starts = texts[0] && !ADDRESS.test(texts[0]) && !hasContact(contactsIn(texts[0])) ? title(texts[0]) : undefined;
    if (hasContact(found)) { records.push({ ...found, company_name: starts ?? heading ?? name }); heading = undefined; }
    else if (name) heading = title(texts.at(-1)!) ?? name;
  }
  return records;
}

/** Mesma empresa repetida (cabeçalho em toda página, por exemplo) entra uma vez só. */
function merge(records: PdfRecord[]): PdfRecord[] {
  const out: PdfRecord[] = [], ids = (r: PdfRecord) => [r.document, r.phone, r.whatsapp].filter(Boolean).map((v) => digits(v!)).concat(r.email ?? []);
  for (const r of records) {
    const mine = ids(r), old = out.find((o) => (!o.document || !r.document || digits(o.document) === digits(r.document)) && ids(o).some((i) => mine.includes(i)));
    if (old) Object.assign(old, { ...r, ...old }); else out.push({ ...r });
  }
  return out;
}

/** Empresas encontradas em fichas (rótulo e valor) ou, sem rótulos, em texto corrido. */
export function pdfRecords(pages: PdfText[][]): PdfRecord[] {
  const lines = toLines(pages), labeled = merge(readLabels(lines));
  if (labeled.length === 1) return [{ ...contactsIn(lines.map(lineText).join("\n")), ...labeled[0] }];
  return labeled.length ? labeled : merge(readBlocks(lines));
}

const table = (records: PdfRecord[]) => {
  const keys = KEYS.filter((k) => k === "company_name" || (k !== "trade_name" && records.some((r) => r[k])));
  return [keys.map((k) => TITLES[k]), ...records.map((r) => keys.map((k) => (k === "company_name" ? r.company_name ?? r.trade_name : r[k]) ?? ""))];
};
/** nameField: o campo que dá nome à linha. Fora das listas de empresas, só vale uma tabela com títulos. */
export function pdfRows(pages: PdfText[][], fields: readonly { id: string; titles: readonly string[] }[], nameField = "company_name"): PdfRows | null {
  const rows = readTable(toLines(pages), new Set(fields.flatMap((f) => f.titles)), new Set(fields.find((f) => f.id === nameField)?.titles));
  if (rows) return { rows, kind: "table" };
  const records = nameField === "company_name" ? pdfRecords(pages) : [];
  return records.length ? { rows: table(records), kind: "records" } : null;
}
/** Para escolher uma empresa só (cadastro de um fornecedor): tabela vira fichas também. */
export function rowsToRecords(rows: string[][], columns: Partial<Record<string, number>>): PdfRecord[] {
  return rows.slice(1).map((r) => Object.fromEntries(KEYS.flatMap((k) => { const v = columns[k] === undefined ? "" : r[columns[k]!]; return v ? [[k, v]] : []; })));
}
