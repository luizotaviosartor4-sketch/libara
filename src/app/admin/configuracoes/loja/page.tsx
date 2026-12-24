import type { Metadata } from "next";
import { can, requireStaff } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { moneyText } from "@/lib/proposals";
import { StoreSettingsForm } from "./form";
import { TiersForm } from "./tiers";

export const metadata: Metadata = { title: "Loja" };

export default async function StoreSettingsPage() {
  const session = await requireStaff("settings.write");
  const supabase = await createClient();
  const count = () => supabase.from("v_catalog").select("id", { count: "exact", head: true });
  const [settings, total, noPhoto, sold, approved, tiers] = await Promise.all([
    supabase.from("settings").select("key, value").in("key", ["store_open", "show_prices_public", "min_order_amount"]),
    count(), count().is("cover_image", null), count().eq("availability", "out_of_stock"),
    supabase.from("customers").select("id", { count: "exact", head: true }).eq("status", "approved"),
    supabase.from("customer_tiers").select("id, name, discount_percent, min_order_amount, payment_terms_days").eq("active", true).order("sort_order"),
  ]);
  const failed = [settings, total, noPhoto, sold, approved, tiers].find((r) => r.error)?.error;
  if (failed) throw new Error(failed.message);
  const value = new Map(settings.data!.map((s) => [s.key, s.value]));
  const min = Number(value.get("min_order_amount") ?? 0);
  return (
    <div className="space-y-4">
    <StoreSettingsForm initial={{ store_open: value.get("store_open") === true, show_prices_public: value.get("show_prices_public") === true, min_order_amount: min > 0 ? moneyText(min) : "" }}
      facts={{ products: total.count ?? 0, noPhoto: noPhoto.count ?? 0, sold: sold.count ?? 0, customers: approved.count ?? 0 }} />
    {can(session, "pricing.write") && <TiersForm initial={tiers.data!.map((t) => ({ id: t.id, name: t.name, discount: String(t.discount_percent).replace(".", ","), min: t.min_order_amount === null ? "" : moneyText(t.min_order_amount), days: String(t.payment_terms_days) }))} />}
    </div>
  );
}
