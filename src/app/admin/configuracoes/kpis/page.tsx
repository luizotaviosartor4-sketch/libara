import type { Metadata } from "next";
import { requireStaff } from "@/lib/auth/session";
import type { Targets } from "@/lib/kpis";
import { createClient } from "@/lib/supabase/server";
import { TargetsForm } from "./form";

export const metadata: Metadata = { title: "Metas dos KPIs" };

export default async function KpiSettingsPage() {
  await requireStaff("settings.write");
  const { data, error } = await (await createClient()).from("settings").select("value").eq("key", "kpi_targets").maybeSingle();
  if (error) throw new Error(error.message);
  const t = (data?.value ?? {}) as Partial<Targets>;
  const text = (n: number | null | undefined) => (n === null || n === undefined ? "" : String(n).replace(".", ","));
  return <TargetsForm initial={{ contact_hours: text(t.contact_hours ?? 24), stale_days: text(t.stale_days ?? 60), min_margin_pct: text(t.min_margin_pct), commission_pct: text(t.commission_pct), logistics_pct: text(t.logistics_pct) }} />;
}
