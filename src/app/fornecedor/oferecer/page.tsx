import type { Metadata } from "next";
import { PageHeader } from "@/components/ui/page-header";
import { requireSupplier } from "@/lib/auth/session";
import { todayBR } from "@/lib/proposals";
import { createClient } from "@/lib/supabase/server";
import { OfferForm } from "./form";

export const metadata: Metadata = { title: "Oferecer mercadoria" };

export default async function OfferLotPage() {
  await requireSupplier();
  const { data } = await (await createClient()).rpc("public_categories");
  return (
    <div className="space-y-5">
      <PageHeader title="Oferecer mercadoria" description="A LIBARA confere os dados antes de mostrar aos lojistas." />
      <div className="mx-auto max-w-3xl"><OfferForm categories={data ?? []} today={todayBR()} /></div>
    </div>
  );
}
