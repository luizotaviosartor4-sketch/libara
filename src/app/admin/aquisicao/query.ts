import "server-only";
import { endOfToday, LEAD_RATINGS, searchTerm } from "@/lib/crm/leads";
import type { createClient } from "@/lib/supabase/server";

type Client = Awaited<ReturnType<typeof createClient>>;
const isUuid = (v: string) => /^[0-9a-f-]{36}$/i.test(v);

/** Filtros das telas de lojistas e de fornecedores em captação. A planilha exportada usa os mesmos. */
export const LEAD_FILTERS = ["q", "etapa", "classe", "segmento", "responsavel", "estado", "contato", "etiqueta", "aviso"] as const;
export type LeadFilters = Record<(typeof LEAD_FILTERS)[number], string>;
export const SUPPLIER_FILTERS = ["q", "etapa", "estoque", "categoria", "responsavel", "contato", "etiqueta", "aviso"] as const;
export type SupplierFilters = Record<(typeof SUPPLIER_FILTERS)[number], string>;
export const readFilters = <K extends string>(keys: readonly K[], get: (k: string) => string) => Object.fromEntries(keys.map((k) => [k, get(k).trim().slice(0, 80)])) as Record<K, string>;

export function leadQuery(supabase: Client, f: LeadFilters) {
  let query = supabase.from("v_leads").select("*", { count: "exact" });
  // Sem etapa escolhida, mostra só os leads em aberto.
  if (!f.etapa) query = query.eq("status", "open");
  else if (f.etapa !== "todas") query = query.eq("stage_code", f.etapa);
  if (f.classe === "sem") query = query.is("rating", null);
  else if ((LEAD_RATINGS as readonly string[]).includes(f.classe)) query = query.eq("rating", f.classe as "A" | "B" | "C");
  if (isUuid(f.segmento)) query = query.eq("segment_id", f.segmento);
  if (f.responsavel === "sem") query = query.is("owner_id", null);
  else if (isUuid(f.responsavel)) query = query.eq("owner_id", f.responsavel);
  if (f.estado) query = query.eq("state", f.estado);
  if (f.contato === "overdue") query = query.lt("next_contact_at", new Date().toISOString());
  if (f.contato === "today") query = query.lte("next_contact_at", endOfToday().toISOString());
  if (f.contato === "none") query = query.is("next_contact_at", null).is("blocked_at", null);
  if (f.etiqueta) query = query.contains("tags", [f.etiqueta]);
  if (f.aviso === "nao") query = query.not("blocked_at", "is", null);
  if (f.aviso === "alertas") query = query.not("alerts_at", "is", null);
  const term = searchTerm(f.q);
  if (term) query = query.like("search", `%${term}%`);
  return query.order("next_contact_at", { ascending: true, nullsFirst: false }).order("created_at", { ascending: false }).order("id");
}

export function supplierLeadQuery(supabase: Client, f: SupplierFilters) {
  let query = supabase.from("v_supplier_leads").select("*", { count: "exact" });
  if (!f.etapa) query = query.not("stage", "in", "(won,lost)");
  else if (f.etapa !== "todas") query = query.eq("stage", f.etapa);
  if (f.estoque) query = query.eq("evidence", f.estoque);
  if (isUuid(f.categoria)) query = query.eq("category_id", f.categoria);
  if (f.responsavel === "sem") query = query.is("owner_id", null);
  else if (isUuid(f.responsavel)) query = query.eq("owner_id", f.responsavel);
  if (f.contato === "overdue") query = query.lt("next_contact_at", new Date().toISOString());
  if (f.contato === "today") query = query.lte("next_contact_at", endOfToday().toISOString());
  if (f.contato === "none") query = query.is("next_contact_at", null).is("blocked_at", null);
  if (f.etiqueta) query = query.contains("tags", [f.etiqueta]);
  if (f.aviso === "nao") query = query.not("blocked_at", "is", null);
  const term = searchTerm(f.q);
  if (term) query = query.like("search", `%${term}%`);
  return query.order("next_contact_at", { ascending: true, nullsFirst: false }).order("created_at", { ascending: false }).order("id");
}

/** Etiquetas já usadas, da mais comum para a menos. */
export async function usedTags(supabase: Client, table: "leads" | "supplier_leads"): Promise<string[]> {
  const { data, error } = await supabase.from(table).select("tags").not("tags", "eq", "{}").limit(1000);
  if (error) throw new Error(error.message);
  const count = new Map<string, number>();
  for (const { tags } of data) for (const t of tags) count.set(t, (count.get(t) ?? 0) + 1);
  return [...count].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "pt-BR")).slice(0, 40).map(([t]) => t);
}
