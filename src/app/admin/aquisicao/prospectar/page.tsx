import type { Metadata } from "next";
import Link from "next/link";
import { Alert } from "@/components/ui";
import { PageHeader } from "@/components/ui/page-header";
import { requireStaff } from "@/lib/auth/session";
import { isPlacesConfigured } from "@/lib/prospecting/places";
import { Prospector } from "./prospector";

export const metadata: Metadata = { title: "Prospectar lojas" };
export const maxDuration = 60;

export default async function ProspectPage() {
  const session = await requireStaff("crm.write");
  return (
    <div className="space-y-6">
      <Link href="/admin/aquisicao" className="back-link">Voltar para os leads</Link>
      <PageHeader title="Prospectar lojas" description="Encontra lojas no Google Maps, confere o site de cada uma e prepara a abordagem. Nada é enviado: você revisa e decide." />
      {isPlacesConfigured() ? <Prospector me={session.userId} /> : (
        <Alert tone="warning" title="Falta ligar o Google Maps">Crie uma chave da Places API (New) no Google Cloud e coloque na Vercel como GOOGLE_MAPS_API_KEY. O passo a passo está em docs/INTEGRACOES.md.</Alert>
      )}
    </div>
  );
}
