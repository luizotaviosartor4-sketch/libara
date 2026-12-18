import "server-only";
import { createClient } from "@/lib/supabase/server";
import { brandOptions, categoryOptions } from "../../produtos/options";

export async function ruleOptions() {
  const supabase = await createClient();
  const [categories, brands, { data: tiers }, { data: customers }] = await Promise.all([
    categoryOptions(),
    brandOptions(),
    supabase.from("customer_tiers").select("id, name").order("sort_order"),
    supabase.from("customers").select("id, legal_name, trade_name").eq("status", "approved").order("legal_name").limit(1000),
  ]);
  return {
    categories,
    brands,
    tiers: (tiers ?? []) as { id: string; name: string }[],
    customers: ((customers ?? []) as { id: string; legal_name: string; trade_name: string | null }[]).map((c) => ({
      id: c.id, name: c.trade_name ? `${c.trade_name} (${c.legal_name})` : c.legal_name,
    })),
  };
}
