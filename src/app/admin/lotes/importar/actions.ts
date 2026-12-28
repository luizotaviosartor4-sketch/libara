"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { dbErrorMessage } from "@/lib/actions/result";
import { requireStaff } from "@/lib/auth/session";
import { plain, type SheetRow } from "@/lib/crm/import";
import { LOT_FIELDS, LOT_IMPORT_LIMIT, type LotField } from "@/lib/lot-import";
import { createClient } from "@/lib/supabase/server";
import { normalizeDocument } from "@/lib/validation/documents";
import { lotSchema } from "@/lib/validation/lots";
import { fieldErrors } from "@/lib/validation/schemas";
import type { RowIssue } from "../../sheet-import";

export type ImportResult = { error?: string; ready?: number; problems?: RowIssue[]; duplicates?: RowIssue[]; warnings?: RowIssue[]; imported?: boolean };

const inputSchema = z.object({
  rows: z.array(z.object({ line: z.number().int(), values: z.record(z.string(), z.string().max(4000)) })).min(1).max(LOT_IMPORT_LIMIT),
  supplier_id: z.union([z.literal(""), z.string().uuid()]), category_id: z.union([z.literal(""), z.string().uuid()]),
});
const LABEL = new Map<string, string>([...LOT_FIELDS.map((f) => [f.id, f.label] as const), ["supplier_id", "Fornecedor"], ["category_id", "Categoria"]]);
const BLANK = Object.fromEntries(["title", "description", "brand", "sku", "batch_code", "gtin", "quantity", "min_order_qty", "asking_price", "min_price", "condition", "freight", "freight_notes", "payment_terms", "city", "state", "stock_since",
  "available_until", "manufactured_on", "expires_on", "certification", "warranty", "restrictions", "legal_issue", "notes"].map((k) => [k, ""]));
type Lot = z.infer<typeof lotSchema>;
/** É o mesmo lote se o fornecedor é o mesmo e bate o número do lote, o código ou, sem eles, o nome. */
const key = (l: { supplier_id: string | null; title: string | null; sku: string | null; batch_code: string | null }) =>
  `${l.supplier_id}|${l.batch_code ? `l:${plain(l.batch_code)}|${plain(l.sku || l.title || "")}` : l.sku ? `c:${plain(l.sku)}` : `n:${plain(l.title ?? "")}`}`;

/** Confere as linhas e, com save=true, cadastra as certas como rascunho (todas ou nenhuma). A conferência é refeita ao gravar. */
export async function importLotsAction(input: { rows: SheetRow<LotField>[]; supplier_id: string; category_id: string }, save: boolean): Promise<ImportResult> {
  await requireStaff("lots.write");
  const parsed = inputSchema.safeParse(input);
  if (!parsed.success) return { error: `Não foi possível ler as linhas. O limite é de ${LOT_IMPORT_LIMIT} por vez.` };
  const { rows, supplier_id, category_id } = parsed.data;
  const supabase = await createClient();
  const [suppliers, categories] = await Promise.all([
    supabase.from("v_suppliers").select("id, document, legal_name, trade_name").eq("active", true).limit(1000), supabase.from("categories").select("id, name").eq("active", true),
  ]);
  const failed = suppliers.error ?? categories.error;
  if (failed) return { error: dbErrorMessage(failed) };
  /** Nome repetido em dois cadastros não identifica ninguém: vira erro, não palpite. */
  const index = (pairs: [string | null | undefined, string][]) => { const m = new Map<string, string | null>(); for (const [k, id] of pairs) if (k) m.set(k, m.has(k) && m.get(k) !== id ? null : id); return m; };
  const supplierBy = index(suppliers.data!.flatMap((s) => [[s.trade_name && plain(s.trade_name), s.id!], [s.legal_name && plain(s.legal_name), s.id!], [s.document && normalizeDocument(s.document), s.id!]]));
  const categoryBy = index(categories.data!.map((c) => [plain(c.name), c.id]));

  const problems: RowIssue[] = [], duplicates: RowIssue[] = [], warnings: RowIssue[] = [], valid: { line: number; lot: Lot }[] = [];
  for (const { line, values: { supplier = "", category = "", unit = "", ...values } } of rows) {
    const name = values.title || "(sem nome)";
    const found = supplier ? supplierBy.get(plain(supplier)) ?? supplierBy.get(normalizeDocument(supplier)) : supplier_id;
    if (!found) {
      problems.push({ line, name, reason: !supplier ? "Sem fornecedor. Escolha um para todas as linhas" : [plain(supplier), normalizeDocument(supplier)].some((k) => supplierBy.get(k) === null) ? `Há mais de um fornecedor chamado “${supplier}”. Use o CNPJ` : `Fornecedor “${supplier}” não está cadastrado ou está inativo` });
      continue;
    }
    const match = category ? categoryBy.get(plain(category)) : null;
    const result = lotSchema.safeParse({ ...BLANK, ...values, supplier_id: found, category_id: match || category_id, unit: unit || "un", evidence: "unverified" });
    if (!result.success) { problems.push({ line, name, reason: Object.entries(fieldErrors(result.error)).map(([f, m]) => `${LABEL.get(f) ?? f}: ${m === "Opção inválida" || f === "unit" ? `“${values[f] ?? unit}” não é uma opção` : m}`).join("; ") }); continue; }
    if (category && !match) warnings.push({ line, name, reason: `Categoria “${category}” não encontrada; ${category_id ? "será usada a escolhida abaixo" : "ficará sem categoria"}` });
    valid.push({ line, lot: result.data });
  }

  const ids = [...new Set(valid.map((v) => v.lot.supplier_id))], known = new Set<string>(), PAGE = 1000;
  for (let from = 0; ids.length; from += PAGE) {
    const { data, error } = await supabase.from("lots").select("supplier_id, title, sku, batch_code").in("supplier_id", ids).not("status", "in", "(sold,closed)").order("id").range(from, from + PAGE - 1);
    if (error) return { error: dbErrorMessage(error) };
    data.forEach((l) => known.add(key(l)));
    if (data.length < PAGE) break;
  }
  const seen = new Set<string>(), fresh: typeof valid = [];
  for (const v of valid) {
    const k = key(v.lot), reason = known.has(k) ? "Este fornecedor já tem um lote igual em andamento" : seen.has(k) ? "Repetida na própria planilha" : null;
    if (reason) duplicates.push({ line: v.line, name: v.lot.title, reason }); else { fresh.push(v); seen.add(k); }
  }
  const kept = new Set(fresh.map((v) => v.line));
  const report = { ready: fresh.length, problems, duplicates, warnings: warnings.filter((w) => kept.has(w.line)) };
  if (!save || !fresh.length) return report;
  const { error } = await supabase.rpc("import_lots", { p_rows: fresh.map((v) => v.lot) });
  if (error) return { ...report, error: dbErrorMessage(error) };
  revalidatePath("/admin", "layout");
  return { ...report, imported: true };
}
