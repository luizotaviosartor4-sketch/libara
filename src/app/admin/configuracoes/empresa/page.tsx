import type { Metadata } from "next";
import { requireStaff } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { formatCNPJ } from "@/lib/validation/documents";
import { formatPhone } from "@/lib/utils/format";
import { CompanyForm } from "./company-form";

export const metadata: Metadata = { title: "Empresa" };

export default async function CompanyPage() {
  await requireStaff("settings.write");
  const supabase = await createClient();
  const { data, error } = await supabase.from("settings").select("value").eq("key", "company").single();
  if (error) throw new Error(error.message);
  const c = data.value as Record<string, string | undefined>;
  return (
    <CompanyForm company={{
      name: c.name ?? "", legal_name: c.legal_name ?? "", document: formatCNPJ(c.document ?? ""), email: c.email ?? "",
      phone: formatPhone(c.phone ?? ""), whatsapp: formatPhone(c.whatsapp ?? ""), address: c.address ?? "",
    }} />
  );
}
