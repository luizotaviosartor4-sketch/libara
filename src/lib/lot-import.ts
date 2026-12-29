import { plain, STATES, type SheetField } from "./crm/import";
import { CONDITIONS, FREIGHTS } from "./lots";
import { UNITS } from "./products";

/** Colunas aceitas na planilha de lotes e os títulos reconhecidos sozinhos (sem acento, em minúsculas). */
export const LOT_IMPORT_LIMIT = 500;
export const LOT_FIELDS = [
  { id: "title", label: "Nome da mercadoria", titles: ["nome da mercadoria", "mercadoria", "produto", "nome do produto", "item", "nome", "descricao do produto"] },
  { id: "supplier", label: "Fornecedor (nome ou CNPJ)", titles: ["fornecedor (nome ou cnpj)", "fornecedor", "cnpj do fornecedor", "cnpj", "empresa"] },
  { id: "category", label: "Categoria", titles: ["categoria", "grupo", "departamento"] },
  { id: "quantity", label: "Quantidade", titles: ["quantidade", "qtd", "qtde", "quant", "saldo", "estoque"] },
  { id: "unit", label: "Unidade", titles: ["unidade", "un", "und", "unid", "unidade de medida"] },
  { id: "asking_price", label: "Preço pedido por unidade (R$)", titles: ["preco pedido por unidade (r$)", "preco pedido", "preco unitario", "valor unitario", "preco", "valor"] },
  { id: "min_price", label: "Menor preço aceito (R$)", titles: ["menor preco aceito (r$)", "menor preco aceito", "preco minimo", "menor preco"] },
  { id: "min_order_qty", label: "Pedido mínimo", titles: ["pedido minimo", "quantidade minima", "minimo"] },
  { id: "condition", label: "Condição", titles: ["condicao", "estado do produto", "situacao do produto"] },
  { id: "brand", label: "Marca", titles: ["marca", "fabricante"] },
  { id: "sku", label: "Código do fornecedor", titles: ["codigo do fornecedor", "sku", "codigo", "referencia", "ref"] },
  { id: "gtin", label: "Código de barras", titles: ["codigo de barras", "gtin", "ean"] },
  { id: "batch_code", label: "Número do lote", titles: ["numero do lote", "lote"] },
  { id: "city", label: "Cidade", titles: ["cidade", "municipio"] },
  { id: "state", label: "Estado (UF)", titles: ["estado (uf)", "uf", "estado"] },
  { id: "freight", label: "Frete", titles: ["frete", "tipo de frete"] },
  { id: "payment_terms", label: "Pagamento", titles: ["pagamento", "condicao de pagamento", "prazo de pagamento"] },
  { id: "available_until", label: "Disponível até", titles: ["disponivel ate", "disponibilidade", "prazo"] },
  { id: "stock_since", label: "Parado desde", titles: ["parado desde", "em estoque desde", "data de entrada", "entrada"] },
  { id: "manufactured_on", label: "Fabricação", titles: ["fabricacao", "data de fabricacao"] },
  { id: "expires_on", label: "Validade", titles: ["validade", "vencimento", "data de validade"] },
  { id: "description", label: "Descrição", titles: ["descricao", "detalhes", "caracteristicas"] },
  { id: "restrictions", label: "Restrições de venda", titles: ["restricoes de venda", "restricoes", "restricao"] },
  { id: "notes", label: "Observações", titles: ["observacoes", "observacao", "obs"] },
] as const satisfies readonly SheetField[];
export type LotField = (typeof LOT_FIELDS)[number]["id"];

const byName = (list: readonly (readonly [string, string])[], extra: Record<string, string>): Record<string, string> => ({ ...Object.fromEntries(list.flatMap(([code, label]) => [[plain(label), code], [code, code]])), ...extra });
const CONDITION = byName(Object.entries(CONDITIONS), { nova: "new", novos: "new", "fora de linha": "discontinued", "caixa danificada": "damaged_box", usada: "used", defeito: "defective" });
const FREIGHT = byName(Object.entries(FREIGHTS), { cif: "supplier", fornecedor: "supplier", fob: "buyer", comprador: "buyer", combinar: "negotiable" });
const UNIT = byName(UNITS.map(([code, label]) => [code, label] as const), { und: "un", unid: "un", unidades: "un", pc: "un", pcs: "un", peca: "un", pecas: "un", pr: "par", caixa: "cx", pacote: "pct", pares: "par", caixas: "cx", pacotes: "pct", kits: "kit", kg: "kg", quilo: "kg", metro: "m", litro: "l", litros: "l", duzias: "dz", fardos: "fd", rolos: "rl", "m²": "m2" });

/** 31/12/2027, 31-12-27 e 2027-12-31 viram 2027-12-31. O que não for data passa como está, e a conferência acusa. */
export function dateValue(v: string): string {
  const m = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2}|\d{4})$/.exec(v);
  if (!m) return v;
  const iso = `${m[3]!.length === 2 ? `20${m[3]}` : m[3]}-${m[2]!.padStart(2, "0")}-${m[1]!.padStart(2, "0")}`, d = new Date(`${iso}T12:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().startsWith(iso) ? iso : v;
}
/** Só ajustes que não mudam a informação. Texto não reconhecido fica como está, para virar erro na conferência. */
export function cleanLot(field: LotField, value: string): string {
  const v = value.trim(), p = plain(v);
  if (!v) return "";
  if (field === "condition") return CONDITION[p] ?? v;
  if (field === "freight") return FREIGHT[p] ?? v;
  if (field === "unit") return UNIT[p] ?? v;
  if (field === "state") return STATES[p] ?? v.toUpperCase();
  if (field === "available_until" || field === "stock_since" || field === "manufactured_on" || field === "expires_on") return dateValue(v);
  // Número do Excel vem com ponto decimal ("12.5"); "1.500" escrito à mão continua sendo mil e quinhentos.
  if (field === "quantity" || field === "min_order_qty") return /^\d+\.\d{1,2}$/.test(v) ? v.replace(".", ",") : v;
  return v;
}
export const LOT_TEMPLATE = [LOT_FIELDS.map((f) => f.label).join(";"), ""].join("\r\n");
