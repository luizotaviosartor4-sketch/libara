import "server-only";
import { notFound } from "next/navigation";
import type { createClient } from "@/lib/supabase/server";

const ID = /^[0-9a-f-]{36}$/i;
/** Loja do endereço: "?lead=…" ou "?cliente=…". */
export async function buyerTarget(supabase: Awaited<ReturnType<typeof createClient>>, sp: Record<string, string | string[] | undefined>) {
  const lead = typeof sp.lead === "string" ? sp.lead : "", customer = typeof sp.cliente === "string" ? sp.cliente : "", id = lead || customer;
  if (!ID.test(id)) notFound();
  const [loja, profile] = await Promise.all([
    lead ? supabase.from("leads").select("company_name").eq("id", id).maybeSingle() : supabase.from("customers").select("trade_name, legal_name").eq("id", id).maybeSingle(),
    supabase.from("v_buyers").select("*").eq(lead ? "lead_id" : "customer_id", id).maybeSingle(),
  ]);
  const failed = loja.error ?? profile.error;
  if (failed) throw new Error(failed.message);
  if (!loja.data) notFound();
  const d = loja.data;
  return { id, target: lead ? "lead" as const : "customer" as const, name: "company_name" in d ? d.company_name : d.trade_name || d.legal_name, profile: profile.data, back: lead ? `/admin/aquisicao/${id}` : `/admin/clientes/${id}`, query: lead ? `lead=${id}` : `cliente=${id}` };
}
