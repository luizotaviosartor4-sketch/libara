import { guessColumns, plain, type SheetField } from "./crm/import";
import { cleanLot } from "./lot-import";

/** Colunas aceitas na lista de produtos e os títulos reconhecidos sozinhos (sem acento, em minúsculas). */
export const PRODUCT_IMPORT_LIMIT = 500;
export const PRODUCT_FIELDS = [
  { id: "name", label: "Nome do produto", titles: ["nome do produto", "produto", "descricao do produto", "nome", "mercadoria", "produtos", "descricao", "item"] },
  { id: "sku", label: "Código", titles: ["codigo", "sku", "codigo (sku)", "codigo do produto", "referencia", "cod", "cod.", "ref", "ref.", "cod. produto"] },
  { id: "category", label: "Categoria", titles: ["categoria", "grupo", "departamento", "secao", "linha"] },
  { id: "brand", label: "Marca", titles: ["marca", "fabricante"] },
  { id: "base_price", label: "Preço de venda (R$)", titles: ["preco de venda (r$)", "preco de venda", "preco venda", "valor de venda", "vlr venda", "vlr. venda", "preco para o lojista", "preco", "preco unitario", "preco unit.", "preco unit",
    "preco (r$)", "preco r$", "valor unitario", "valor unit.", "valor unit", "vlr. unit.", "vlr unit", "vl. unit.", "vl unit", "unitario", "valor", "valor (r$)", "valor r$", "r$"] },
  { id: "cost", label: "Custo (R$)", titles: ["custo (r$)", "custo", "preco de custo", "preco custo", "valor de custo", "custo unitario", "vlr custo", "vlr. custo", "preco de compra"] },
  { id: "stock", label: "Quantidade", titles: ["quantidade", "estoque", "qtd", "qtde", "qtd.", "qtde.", "quant.", "quant", "saldo", "estoque atual"] },
  { id: "unit", label: "Vendido por (unidade, caixa…)", titles: ["vendido por (unidade, caixa…)", "unidade", "un", "und", "unid", "un.", "und.", "unid.", "unidade de medida", "embalagem"] },
  { id: "min_order_qty", label: "Mínimo por pedido", titles: ["minimo por pedido", "pedido minimo", "quantidade minima", "qtd minima", "minimo"] },
  { id: "suggested_retail_price", label: "Preço sugerido ao lojista (R$)", titles: ["preco sugerido ao lojista (r$)", "preco sugerido", "preco de revenda", "preco ao consumidor", "preco consumidor", "pvp"] },
  { id: "ean", label: "Código de barras", titles: ["codigo de barras", "ean", "gtin", "cod. barras", "cod barras", "cod. de barras"] },
  { id: "ncm", label: "NCM", titles: ["ncm"] },
  { id: "short_description", label: "Resumo", titles: ["resumo"] },
  { id: "description", label: "Descrição", titles: ["descricao completa", "descricao detalhada", "detalhes", "caracteristicas", "observacoes", "obs", "descricao"] },
] as const satisfies readonly SheetField[];
export type ProductField = (typeof PRODUCT_FIELDS)[number]["id"];
export type ProductColumns = Partial<Record<ProductField, number>>;

/** Colunas pelo título. "Item" ou "Produto" com números (1, 2, 3…) é contador ou código, não é o nome. */
export function guessProductColumns(rows: string[][], header: number): ProductColumns {
  const titles = [...rows[header]!], body = rows.slice(header + 1);
  for (;;) {
    const map = guessColumns(titles, PRODUCT_FIELDS);
    if (map.name === undefined) return map;
    const cells = body.map((r) => r[map.name!]?.trim() ?? "").filter(Boolean).slice(0, 40);
    if (!cells.length || cells.filter((c) => /\p{L}{2}/u.test(c)).length * 2 >= cells.length) return map;
    titles[map.name] = "";
  }
}
/** "Preço" ou "Valor" sozinho não diz de quem é: na lista do fornecedor é o custo da LIBARA. Nesse caso a tela pergunta. */
export const unclearPrice = (header: string[], columns: ProductColumns) =>
  columns.base_price !== undefined && columns.cost === undefined && !/vend|lojista/.test(plain(header[columns.base_price] ?? ""));

/** Só ajustes que não mudam a informação; o que não reconhece fica como está e a conferência acusa. */
export function cleanProduct(field: ProductField, value: string): string {
  const v = value.trim();
  if (field === "sku") return v.replace(/\s+/g, "-");
  if (field === "unit") return cleanLot("unit", v.replace(/\.$/, ""));
  // "120 un" → 120; número do Excel vem com ponto decimal.
  if (field === "stock" || field === "min_order_qty") return cleanLot("quantity", v.replace(/^(-?[\d.,]+)\s*\p{L}+\.?$/u, "$1"));
  return v;
}

/** "50" ou "50%" → 50. Vazio → null; inválido → NaN. */
export function parseMarkup(value: string): number | null {
  const v = value.replace(/[%\s]/g, "").replace(",", ".");
  if (!v) return null;
  return /^\d{1,4}(\.\d{1,2})?$/.test(v) && Number(v) <= 1000 ? Number(v) : NaN;
}
/** Custo mais o percentual, arredondado para centavos. */
export const priceFrom = (cost: number, markup: number) => Math.round(cost * (100 + markup) + 1e-7) / 100;

export const PRODUCT_TEMPLATE = [PRODUCT_FIELDS.map((f) => f.label).join(";"), ""].join("\r\n");
