import type { Metadata } from "next";
import { requireStaff } from "@/lib/auth/session";
import { readWeights } from "@/lib/match/score";
import { createClient } from "@/lib/supabase/server";
import { WeightsForm } from "./form";

export const metadata: Metadata = { title: "Nota dos lotes" };

export default async function LotSettingsPage() {
  await requireStaff("settings.write");
  const { data, error } = await (await createClient()).from("settings").select("value").eq("key", "lot_score").maybeSingle();
  if (error) throw new Error(error.message);
  return <WeightsForm initial={Object.fromEntries(Object.entries(readWeights(data?.value)).map(([k, v]) => [k, String(v)]))} />;
}
