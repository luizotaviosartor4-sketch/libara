"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { dbErrorMessage } from "@/lib/actions/result";
import { can, requireStaff } from "@/lib/auth/session";
import { plain, type SheetRow } from "@/lib/crm/import";
import { parseMoney } from "@/lib/crm/leads";
import { parseMarkup, priceFrom, PRODUCT_FIELDS, PRODUCT_IMPORT_LIMIT, type ProductField } from "@/lib/product-import";
import { isFractional, parseQty } from "@/lib/products";
import { createClient } from "@/lib/supabase/server";
import { formatBRL } from "@/lib/utils/format";
import { productSchema } from "@/lib/validation/products";
import { fieldErrors } from "@/lib/validation/schemas";
import type { RowIssue } from "../../sheet-import";
import { seesCost } from "../access";

export type ProductImportOptions = { supplier_id: string; category_id: string; markup: string; stock: boolean };
export type ProductPreview = { line: number; name: string; price: number; cost: number | null; unit: string; stock: number };
export type ProductImportResult = { error?: string; ready?: number; problems?: RowIssue[]; duplicates?: RowIssue[]; warnings?: RowIssue[]; newCategories?: string[]; preview?: ProductPreview[]; imported?: boolean };

const optional = z.union([z.literal(""), z.string().uuid()]);
const inputSchema = z.object({
  rows: z.array(z.object({ line: z.number().int(), values: z.record(z.string(), z.string().max(4000)) })).min(1).max(PRODUCT_IMPORT_LIMIT),
  supplier_id: optional, category_id: optional, markup: z.string().max(12), stock: z.boolean(),
});
const LABEL = new Map<string, string>([...PRODUCT_FIELDS.map((f) => [f.id, f.label.replace(/ \(.*/, "")] as const)]);
const BLANK = { name: "", sku: "", category_id: "", brand: "", base_price: "", suggested_retail_price: "", unit: "un", min_order_qty: "", min_stock: "", ean: "", ncm: "", short_description: "", description: "" };
type Product = z.infer<typeof productSchema>;
type Ready = { line: number; product: Product; stock: number; newCategory: string | null };

/** Confere a lista e, com save=true, cadastra os produtos certos (todos ou nenhum). A conferência é refeita ao gravar. */
export async function importProductsAction(input: ProductImportOptions & { rows: SheetRow<ProductField>[] }, save: boolean): Promise<ProductImportResult> {
  const session = await requireStaff("products.write");
  const parsed = inputSchema.safeParse(input);
  if (!parsed.success) return { error: `Não foi possível ler as linhas. O limite é de ${PRODUCT_IMPORT_LIMIT} por vez.` };
  const { rows, supplier_id, category_id, stock: withStock } = parsed.data;
  const markup = parseMarkup(parsed.data.markup), costs = seesCost(session);
  if (Number.isNaN(markup)) return { error: "Quanto somar ao custo: use um número de 0 a 1.000. Exemplo: 50" };
  if (withStock && !can(session, "inventory.write")) return { error: "Você não tem permissão para lançar estoque. Desmarque essa opção." };
  if (supplier_id && !can(session, "suppliers.write")) return { error: "Você não tem permissão para ligar o fornecedor." };

  const supabase = await createClient();
  const { data: categories, error: failed } = await supabase.from("categories").select("id, name, active");
  if (failed) return { error: dbErrorMessage(failed) };
  const bySku = new Map<string, string>(), byEan = new Map<string, string>(), byName = new Map<string, string>(), PAGE = 1000;
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await supabase.from("products").select("sku, name, ean, active").order("id").range(from, from + PAGE - 1);
    if (error) return { error: dbErrorMessage(error) };
    for (const p of data) {
      const who = `“${p.name}”${p.active ? "" : " (inativo)"}`;
      bySku.set(String(p.sku).toLowerCase(), who); byName.set(plain(p.name), who);
      if (p.ean) byEan.set(p.ean, who);
    }
    if (data.length < PAGE) break;
  }

  const problems: RowIssue[] = [], duplicates: RowIssue[] = [], warnings: RowIssue[] = [], ready: Ready[] = [];
  const seenSku = new Set<string>(), seenEan = new Set<string>(), seenName = new Set<string>();
  for (const { line, values: { category = "", stock = "", ...values } } of rows) {
    const name = values.name || "(sem nome)", notes: string[] = [];
    if (!costs) delete values.cost;
    // Preço de venda calculado só onde a lista não traz um.
    const cost = values.cost ? parseMoney(values.cost) : null;
    if (!values.base_price && markup !== null && cost) values.base_price = String(priceFrom(cost, markup));

    let result = productSchema.safeParse({ ...BLANK, ...values, category_id });
    if (!result.success) {
      // Código de barras e NCM errados não impedem o cadastro: ficam em branco, com aviso.
      const wrong = fieldErrors(result.error);
      for (const f of ["ean", "ncm"] as const) if (wrong[f]) { notes.push(`${LABEL.get(f)} “${values[f]}” é inválido e ficará em branco`); values[f] = ""; }
      result = productSchema.safeParse({ ...BLANK, ...values, category_id });
    }
    if (!result.success) {
      problems.push({ line, name, reason: Object.entries(fieldErrors(result.error)).map(([f, m]) =>
        f === "base_price" && !values.base_price ? (values.cost ? "Sem preço de venda. Informe quanto somar ao custo" : "Sem preço") : f === "unit" ? `Unidade “${values.unit}” não é uma opção` : `${LABEL.get(f) ?? f}: ${m}`).join("; ") });
      continue;
    }
    const product = result.data, sku = product.sku.toLowerCase(), key = plain(product.name);
    const known = sku && bySku.has(sku) ? `Já existe o produto ${bySku.get(sku)} com este código`
      : product.ean && byEan.has(product.ean) ? `Já existe o produto ${byEan.get(product.ean)} com este código de barras`
      : !sku && byName.has(key) ? "Já existe um produto com este nome"
      : (sku && seenSku.has(sku)) || (product.ean && seenEan.has(product.ean)) || (!sku && seenName.has(key)) ? "Repetido na própria lista" : null;
    if (known) { duplicates.push({ line, name, reason: known }); continue; }
    if (sku) seenSku.add(sku);
    if (product.ean) seenEan.add(product.ean);
    seenName.add(key);

    let newCategory: string | null = null;
    if (category) {
      const same = categories.filter((c) => plain(c.name) === plain(category)), active = same.filter((c) => c.active);
      if (active.length === 1) product.category_id = active[0]!.id;
      else if (!same.length && category.length >= 2 && category.length <= 80) { newCategory = category.replace(/\s+/g, " "); product.category_id = null; }
      else notes.push(`Categoria “${category.slice(0, 40)}” ${active.length ? "existe mais de uma vez" : same.length ? "está inativa" : "não serve como nome"}; ${category_id ? "será usada a escolhida para todos" : "ficará sem categoria"}`);
    }
    let quantity = 0;
    if (withStock && stock) {
      const n = parseQty(stock);
      if (n === null || Number.isNaN(n) || n > 9_999_999 || (!isFractional(product.unit) && !Number.isInteger(n))) notes.push(`Quantidade “${stock}” não serve; o estoque ficará zerado`);
      else quantity = n;
    }
    if (product.cost != null && product.base_price! <= product.cost) notes.push(`O preço de ${formatBRL(product.base_price)} não dá lucro: o custo é ${formatBRL(product.cost)}`);
    if (notes.length) warnings.push({ line, name, reason: notes.join("; ") });
    ready.push({ line, product, stock: quantity, newCategory });
  }

  // "Beleza" e "beleza" na mesma lista são uma categoria só: vale a primeira grafia.
  const fresh = new Map<string, string>();
  for (const r of ready) if (r.newCategory) { const k = plain(r.newCategory); if (!fresh.has(k)) fresh.set(k, r.newCategory); r.newCategory = fresh.get(k)!; }
  const report: ProductImportResult = {
    ready: ready.length, problems, duplicates, warnings, newCategories: [...fresh.values()],
    preview: ready.slice(0, 5).map(({ line, product: p, stock }) => ({ line, name: p.name, price: p.base_price!, cost: p.cost ?? null, unit: p.unit, stock })),
  };
  if (!save || !ready.length) return report;
  const { error } = await supabase.rpc("import_products", {
    p_rows: ready.map(({ product, stock, newCategory }) => ({ ...product, stock, new_category: newCategory })), ...(supplier_id && { p_supplier: supplier_id }),
  });
  if (error) return { ...report, error: dbErrorMessage(error, { "23505": "Um dos códigos acabou de ser cadastrado por outra pessoa. Confira a lista de novo.", "23503": "A categoria ou o fornecedor não existe mais. Recarregue a página." }) };
  revalidatePath("/admin", "layout");
  return { ...report, imported: true };
}
