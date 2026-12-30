"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { AUDIENCES, companySide, type Audience } from "@/lib/acquisition";
import { dbErrorMessage } from "@/lib/actions/result";
import { requireStaff } from "@/lib/auth/session";
import { IMPORT_FIELDS, IMPORT_LIMIT, plain, SUPPLIER_IMPORT_FIELDS, type ImportRow } from "@/lib/crm/import";
import { createClient } from "@/lib/supabase/server";
import { formatDateTime } from "@/lib/utils/format";
import { fullLeadSchema, originSchema, supplierRowSchema } from "@/lib/validation/acquisition";
import { fieldErrors } from "@/lib/validation/schemas";
import type { RowIssue } from "../../sheet-import";

export type ImportResult = {
  error?: string;
  /** Campos de "para todos" com erro. */
  fields?: Record<string, string>;
  /** Quantos podem entrar (conferência) ou entraram (importação). */
  ready?: number;
  problems?: RowIssue[]; duplicates?: RowIssue[];
  /** Entram, mas algo da planilha não foi aproveitado. */
  warnings?: RowIssue[];
  imported?: boolean;
  /** Quando este mesmo arquivo já foi importado. */
  before?: string;
};
export type ImportDefaults = { source: string; segment_id: string; owner_id: string; tags: string; legal_basis: string; contact_kind: string; obtained_on: string };
export type ImportInput = { audience: Audience; run: string; file: string; hash: string; rows: ImportRow[]; defaults: ImportDefaults };

const optionalUuid = z.union([z.literal(""), z.string().uuid()]);
const inputSchema = z.object({
  audience: z.enum(["buyer", "supplier"]), run: z.string().uuid(), file: z.string().min(1).transform((v) => v.slice(0, 200)), hash: z.string().regex(/^[0-9a-f]{64}$/),
  rows: z.array(z.object({ line: z.number().int(), values: z.record(z.string(), z.string().max(4000)) })).min(1).max(IMPORT_LIMIT),
  defaults: z.object({ source: z.string().trim().max(80), segment_id: optionalUuid, owner_id: optionalUuid, tags: z.string().max(600), legal_basis: z.string(), contact_kind: z.string(), obtained_on: z.string() }),
});
const LABEL = new Map<string, string>([...IMPORT_FIELDS, ...SUPPLIER_IMPORT_FIELDS].map((f) => [f.id, f.label]));
const chunks = <T,>(list: T[], size: number) => Array.from({ length: Math.ceil(list.length / size) }, (_, i) => list.slice(i * size, (i + 1) * size));
type Contact = { company_name: string; city: string | null; phone: string | null; whatsapp: string | null; document: string | null };

/**
 * Confere as linhas e, com save=true, cadastra as que estão certas (todas ou nenhuma) e guarda o que ficou de fora.
 * A conferência é refeita na hora de gravar: nada do que o navegador diz é aceito sem validar.
 */
export async function importContactsAction(input: ImportInput, save: boolean): Promise<ImportResult> {
  await requireStaff("crm.write");
  const parsed = inputSchema.safeParse(input);
  if (!parsed.success) return { error: `Não foi possível ler as linhas. O limite é de ${IMPORT_LIMIT} por vez.` };
  const { audience, run, file, hash, rows, defaults: { source, segment_id, owner_id, ...origin } } = parsed.data;
  const shared = originSchema.safeParse(origin);
  if (!shared.success) return { fields: fieldErrors(shared.error) };
  const buyer = audience === "buyer", what = buyer ? "um lead cadastrado" : "uma empresa em captação";
  const supabase = await createClient();

  const [segments, runs] = await Promise.all([
    buyer ? supabase.from("segments").select("id, name").eq("active", true) : null,
    supabase.from("import_runs").select("created_at").eq("file_hash", hash).eq("audience", audience).neq("id", run).order("created_at", { ascending: false }).limit(1),
  ]);
  const failed = segments?.error ?? runs.error;
  if (failed) return { error: dbErrorMessage(failed) };
  const segmentByName = new Map((segments?.data ?? []).map((s) => [plain(String(s.name)), s.id]));

  const problems: RowIssue[] = [], duplicates: RowIssue[] = [], warnings: RowIssue[] = [];
  const valid: { line: number; lead: Contact }[] = [];
  const blank = { ...Object.fromEntries((buyer ? IMPORT_FIELDS : SUPPLIER_IMPORT_FIELDS).map((f) => [f.id, ""])), owner_id, segment_id: "", ...origin };
  for (const { line, values: { segment = "", ...values } } of rows) {
    const name = values.company_name || "(sem nome)", match = segmentByName.get(plain(segment)), raw = { ...blank, ...values, source: values.source || source };
    const result = buyer ? fullLeadSchema.safeParse({ ...raw, segment_id: match ?? segment_id }) : supplierRowSchema.safeParse(raw);
    if (!result.success) {
      problems.push({ line, name, reason: Object.entries(fieldErrors(result.error)).map(([f, m]) => `${LABEL.get(f) ?? f}: ${m}`).join("; ") });
      continue;
    }
    if (buyer && segment && !match) warnings.push({ line, name, reason: `Segmento “${segment}” não existe em Configurações${segment_id ? "; será usado o escolhido abaixo" : "; ficará sem segmento"}` });
    valid.push({ line, lead: result.data });
  }

  // Mesmo CNPJ, telefone ou WhatsApp, ou mesmo nome e cidade: já é a mesma empresa.
  const columns = "company_name, city, phone, whatsapp, document";
  const numbersOf = (l: { phone: string | null; whatsapp: string | null }) => [l.phone, l.whatsapp].filter((n): n is string => Boolean(n));
  const placeOf = (l: { company_name: string; city: string | null }) => `${plain(l.company_name)}|${plain(l.city ?? "")}`;
  const lookup = (table: "leads" | "supplier_leads") => [
    ...chunks([...new Set(valid.flatMap((v) => numbersOf(v.lead)))], 100).map((list) => supabase.from(table).select(columns).or(`phone.in.(${list.join(",")}),whatsapp.in.(${list.join(",")})`)),
    ...chunks([...new Set(valid.flatMap((v) => v.lead.document ?? []))], 100).map((list) => supabase.from(table).select(columns).in("document", list)),
    // ilike ignora maiúsculas; o nome e a cidade são comparados de novo abaixo.
    ...chunks([...new Set(valid.map((v) => v.lead.company_name))], 25).map((list) => supabase.from(table).select(columns).or(list.map((n) => `company_name.ilike."${n.replace(/["\\]/g, "\\$&")}"`).join(","))),
  ];
  // As duas listas são olhadas: repetida na mesma não entra; repetida na outra entra com aviso.
  const read = async (table: "leads" | "supplier_leads") => {
    const phones = new Set<string>(), places = new Set<string>(), documents = new Set<string>();
    for (const { data, error } of await Promise.all(lookup(table))) {
      if (error) return { error: dbErrorMessage(error) };
      for (const l of data) { numbersOf(l).forEach((n) => phones.add(n)); places.add(placeOf(l)); if (l.document) documents.add(l.document); }
    }
    return { phones, places, documents };
  };
  const [same, across] = await Promise.all([read(buyer ? "leads" : "supplier_leads"), read(buyer ? "supplier_leads" : "leads")]);
  if ("error" in same) return same;
  if ("error" in across) return across;
  const { phones, places, documents } = same, other = AUDIENCES[buyer ? "supplier" : "buyer"];
  const fresh: typeof valid = [], seenPhones = new Set<string>(), seenPlaces = new Set<string>(), seenDocuments = new Set<string>();
  for (const v of valid) {
    const numbers = numbersOf(v.lead), place = placeOf(v.lead), doc = v.lead.document;
    const reason = doc && documents.has(doc) ? `CNPJ já está em ${what}`
      : numbers.some((n) => phones.has(n)) ? `Telefone já está em ${what}`
      : places.has(place) ? `Já existe ${what} com este nome e cidade`
      : (doc && seenDocuments.has(doc)) || numbers.some((n) => seenPhones.has(n)) || seenPlaces.has(place) ? "Repetida na própria planilha" : null;
    if (reason) duplicates.push({ line: v.line, name: v.lead.company_name, reason });
    else {
      const twin = (doc && across.documents.has(doc)) || numbers.some((n) => across.phones.has(n)) || across.places.has(place), side = companySide(v.lead.company_name);
      if (twin) warnings.push({ line: v.line, name: v.lead.company_name, reason: `Já está em ${other.label}. Confira se é ${AUDIENCES[audience].one} mesmo` });
      else if (side && side !== audience) warnings.push({ line: v.line, name: v.lead.company_name, reason: `Pelo nome, parece ${other.one}` });
      fresh.push(v); numbers.forEach((n) => seenPhones.add(n)); seenPlaces.add(place); if (doc) seenDocuments.add(doc);
    }
  }
  const kept = new Set(fresh.map((v) => v.line));
  const previous = runs.data![0];
  const report = { ready: fresh.length, problems, duplicates, warnings: warnings.filter((w) => kept.has(w.line)), before: previous && formatDateTime(previous.created_at) };
  if (!save || !fresh.length) return report;

  const issues = [...problems.map((i) => ({ ...i, kind: "problem" })), ...duplicates.map((i) => ({ ...i, kind: "duplicate" })), ...report.warnings.map((i) => ({ ...i, kind: "warning" }))];
  const { data, error } = await supabase.rpc("import_contacts", { p_run: { id: run, audience, file_name: file, file_hash: hash, source, total: rows.length, issues }, p_rows: fresh.map((v) => v.lead) });
  if (error) return { ...report, error: dbErrorMessage(error) };
  revalidatePath("/admin", "layout");
  return { ...report, ready: data, imported: true };
}
