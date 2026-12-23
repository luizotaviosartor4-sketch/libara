import type { Metadata } from "next";
import { requireStaff } from "@/lib/auth/session";
import { remindersToForm } from "@/lib/reminders";
import { createClient } from "@/lib/supabase/server";
import { formatDateTime } from "@/lib/utils/format";
import { RemindersForm } from "./form";

export const metadata: Metadata = { title: "Lembretes" };

export default async function RemindersPage() {
  await requireStaff("settings.write");
  const supabase = await createClient();
  const [saved, run] = await Promise.all([
    supabase.from("settings").select("value").eq("key", "reminders").maybeSingle(),
    supabase.from("reminder_runs").select("ran_at, sent").order("id", { ascending: false }).limit(1).maybeSingle(),
  ]);
  const failed = saved.error ?? run.error;
  if (failed) throw new Error(failed.message);
  const last = run.data && `Última conferência em ${formatDateTime(run.data.ran_at)}: ${run.data.sent === 0 ? "nenhum aviso novo" : run.data.sent === 1 ? "1 aviso novo" : `${run.data.sent} avisos novos`}.`;
  return <RemindersForm initial={remindersToForm(saved.data?.value)} last={last ?? "Ainda não houve conferência."} />;
}
