import type { Metadata } from "next";
import { requireStaff } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { proposalSettings } from "../../negociacoes/settings";
import { ProposalSettingsForm } from "./form";

export const metadata: Metadata = { title: "Propostas" };

export default async function ProposalSettingsPage() {
  await requireStaff("settings.write");
  const s = await proposalSettings(await createClient());
  return <ProposalSettingsForm initial={{ max_discount: s.max_discount === null ? "" : String(s.max_discount).replace(".", ","), valid_days: String(s.valid_days) }} />;
}
