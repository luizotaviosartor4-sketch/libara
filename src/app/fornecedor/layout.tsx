import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { SupplierShell } from "@/components/supplier-shell";
import { requireSupplier } from "@/lib/auth/session";
import { isSupabaseConfigured } from "@/lib/env";
import { myLots } from "./data";

export const metadata: Metadata = { robots: { index: false } };

export default async function SupplierLayout({ children }: { children: React.ReactNode }) {
  if (!isSupabaseConfigured()) redirect("/configuracao-pendente");
  await requireSupplier();
  return <SupplierShell prepare={(await myLots()).filter((l) => l.prepare > 0).length}>{children}</SupplierShell>;
}
