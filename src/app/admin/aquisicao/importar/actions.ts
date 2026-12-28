"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { dbErrorMessage } from "@/lib/actions/result";
import { requireStaff } from "@/lib/auth/session";
import { IMPORT_FIELDS, IMPORT_LIMIT, plain, type ImportRow } from "@/lib/crm/import";
import { createClient } from "@/lib/supabase/server";
import { leadSchema } from "@/lib/validation/leads";
import { fieldErrors } from "@/lib/validation/schemas";
import type { RowIssue } from "../../sheet-import";

export type ImportResult = {
  error?: string;
  /** Quantos podem entrar (conferência) ou entraram (importação). */
  ready?: number;
  problems?: RowIssue[]; duplicates?: RowIssue[];
  /** Entram, mas algo da planilha não foi aproveitado. */
  warnings?: RowIssue[];
  imported?: boolean;
};

const inputSchema = z.object({
  rows: z.array(z.object({ line: z.number().int(), values: z.record(z.string(), z.string().max(4000)) })).min(1).max(IMPORT_LIMIT),
  source: z.string().trim().max(80),
  segment_id: z.union([z.literal(""), z.string().uuid()]),
  owner_id: z.union([z.literal(""), z.string().uuid()]),
});
const LABEL = new Map<string, string>(IMPORT_FIELDS.map((f) => [f.id, f.label]));
const chunks = <T,>(list: T[], size: number) => Array.from({ length: Math.ceil(list.length / size) }, (_, i) => list.slice(i * size, (i + 1) * size));

/**
 * Confere as linhas e, com save=true, cadastra as que estão certas (todas ou nenhuma).
 * A conferência é refeita na hora de gravar: nada do que o navegador diz é aceito sem validar.
 */
export async function importLeadsAction(input: { rows: ImportRow[]; source: string; segment_id: string; owner_id: string }, save: boolean): Promise<ImportResult> {
  await requireStaff("crm.write");
  const parsed = inputSchema.safeParse(input);
  if (!parsed.success) return { error: `Não foi possível ler as linhas. O limite é de ${IMPORT_LIMIT} por vez.` };
  const { rows, source, segment_id, owner_id } = parsed.data;
  const supabase = await createClient();

  const { data: segments, error: segmentError } = await supabase.from("segments").select("id, name").eq("active", true);
  if (segmentError) return { error: dbErrorMessage(segmentError) };
  const segmentByName = new Map(segments.map((s) => [plain(String(s.name)), s.id]));

  const problems: RowIssue[] = [];
  const duplicates: RowIssue[] = [];
  const warnings: RowIssue[] = [];
  const valid: { line: number; lead: z.infer<typeof leadSchema> }[] = [];
  const blank = Object.fromEntries([...IMPORT_FIELDS.map((f) => [f.id, ""]), ["owner_id", owner_id], ["segment_id", ""]]);
  for (const { line, values: { segment = "", ...values } } of rows) {
    const name = values.company_name || "(sem nome)";
    const match = segmentByName.get(plain(segment));
    const result = leadSchema.safeParse({ ...blank, ...values, source: values.source || source, segment_id: match ?? segment_id });
    if (!result.success) {
      const reason = Object.entries(fieldErrors(result.error)).map(([f, m]) => `${LABEL.get(f) ?? f}: ${m}`).join("; ");
      problems.push({ line, name, reason });
      continue;
    }
    if (segment && !match) warnings.push({ line, name, reason: `Segmento “${segment}” não existe em Configurações${segment_id ? "; será usado o escolhido abaixo" : "; ficará sem segmento"}` });
    valid.push({ line, lead: result.data });
  }

  // Mesmo CNPJ, telefone ou WhatsApp, ou mesmo nome e cidade: já é a mesma loja.
  const numbersOf = (l: { phone: string | null; whatsapp: string | null }) => [l.phone, l.whatsapp].filter((n): n is string => Boolean(n));
  const placeOf = (l: { company_name: string; city: string | null }) => `${plain(l.company_name)}|${plain(l.city ?? "")}`;
  const phones = new Set<string>();
  const places = new Set<string>();
  const documents = new Set<string>();
  const queries = [
    ...chunks([...new Set(valid.flatMap((v) => numbersOf(v.lead)))], 100).map((list) =>
      supabase.from("leads").select("company_name, city, phone, whatsapp, document").or(`phone.in.(${list.join(",")}),whatsapp.in.(${list.join(",")})`)),
    ...chunks([...new Set(valid.flatMap((v) => v.lead.document ?? []))], 100).map((list) => supabase.from("leads").select("company_name, city, phone, whatsapp, document").in("document", list)),
    ...chunks([...new Set(valid.map((v) => v.lead.company_name))], 25).map((list) =>
      // ilike ignora maiúsculas; o nome e a cidade são comparados de novo abaixo.
      supabase.from("leads").select("company_name, city, phone, whatsapp, document").or(list.map((n) => `company_name.ilike."${n.replace(/["\\]/g, "\\$&")}"`).join(","))),
  ];
  for (const { data, error } of await Promise.all(queries)) {
    if (error) return { error: dbErrorMessage(error) };
    for (const l of data) { numbersOf(l).forEach((n) => phones.add(n)); places.add(placeOf(l)); if (l.document) documents.add(l.document); }
  }
  const fresh: typeof valid = [];
  const seenPhones = new Set<string>();
  const seenPlaces = new Set<string>();
  const seenDocuments = new Set<string>();
  for (const v of valid) {
    const numbers = numbersOf(v.lead);
    const place = placeOf(v.lead);
    const doc = v.lead.document;
    const reason = doc && documents.has(doc) ? "CNPJ já está em um lead cadastrado"
      : numbers.some((n) => phones.has(n)) ? "Telefone já está em um lead cadastrado"
      : places.has(place) ? "Já existe um lead com este nome e cidade"
      : (doc && seenDocuments.has(doc)) || numbers.some((n) => seenPhones.has(n)) || seenPlaces.has(place) ? "Repetida na própria planilha" : null;
    if (reason) duplicates.push({ line: v.line, name: v.lead.company_name, reason });
    else { fresh.push(v); numbers.forEach((n) => seenPhones.add(n)); seenPlaces.add(place); if (doc) seenDocuments.add(doc); }
  }
  const kept = new Set(fresh.map((v) => v.line));
  const report = { ready: fresh.length, problems, duplicates, warnings: warnings.filter((w) => kept.has(w.line)) };
  if (!save || !fresh.length) return report;

  const { error } = await supabase.from("leads").insert(fresh.map((v) => v.lead));
  if (error) return { ...report, error: dbErrorMessage(error) };
  revalidatePath("/admin", "layout");
  return { ...report, imported: true };
}
