import "server-only";
import type { createClient } from "@/lib/supabase/server";
import type { Results } from "@/lib/pricing/form";
import type { Simulation } from "./simulations";

/** Simulações de um lote; sem lote, as que a pessoa salvou soltas. */
export async function loadSimulations(supabase: Awaited<ReturnType<typeof createClient>>, me: string, lotId: string | null): Promise<Simulation[]> {
  const base = supabase.from("lot_simulations").select("id, title, created_at, created_by, results, profiles(full_name, email)");
  const { data, error } = await (lotId ? base.eq("lot_id", lotId) : base.is("lot_id", null).eq("created_by", me)).order("created_at", { ascending: false }).limit(50);
  if (error) throw new Error(error.message);
  return data.map((s) => {
    const r = (s.results as unknown as Results).base;
    return { id: s.id, title: s.title, at: s.created_at, who: s.profiles?.full_name || String(s.profiles?.email ?? "Equipe"), mine: s.created_by === me, result: r.operatingResult, roi: r.roiPct };
  });
}
