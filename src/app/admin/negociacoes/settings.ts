import "server-only";
import type { createClient } from "@/lib/supabase/server";

/** Regras das propostas (Configurações → Propostas). max_discount nulo: sem limite. */
export async function proposalSettings(supabase: Awaited<ReturnType<typeof createClient>>) {
  const { data, error } = await supabase.from("settings").select("value").eq("key", "proposals").maybeSingle();
  if (error) throw new Error(error.message);
  const value = (data?.value ?? {}) as { max_discount?: number | null; valid_days?: number };
  return { max_discount: value.max_discount ?? null, valid_days: value.valid_days ?? 7 };
}
