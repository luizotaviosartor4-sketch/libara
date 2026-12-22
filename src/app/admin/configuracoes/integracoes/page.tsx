import type { Metadata } from "next";
import { Badge, Card } from "@/components/ui";
import { requireStaff } from "@/lib/auth/session";
import { getIntegrationStatus } from "@/lib/integrations/status";

export const metadata: Metadata = { title: "Integrações" };

export default async function IntegrationsPage() {
  await requireStaff("settings.write");
  return (
    <Card className="p-6">
      <h2 className="font-semibold text-navy-950">Serviços externos</h2>
      <p className="mt-1 max-w-2xl text-sm text-neutral-600">
        Cada integração depende de credenciais cadastradas como variáveis de ambiente na hospedagem.
        Sem elas, o recurso fica desligado; nada é simulado.
      </p>
      <ul className="mt-4 divide-y divide-neutral-100">
        {getIntegrationStatus().map((i) => (
          <li key={i.key} className="flex flex-wrap items-start justify-between gap-3 py-4 text-sm">
            <div className="min-w-0">
              <p className="font-medium text-neutral-900">{i.label}</p>
              <p className="mt-0.5 text-neutral-600">Usada a partir da Fase {i.phase}.</p>
              {!i.configured && <p className="mt-1 break-words text-neutral-600">Falta: <code className="text-xs">{i.missing.join(", ")}</code></p>}
            </div>
            <Badge tone={i.configured ? "green" : "neutral"}>{i.configured ? "Credenciais presentes" : "Não configurada"}</Badge>
          </li>
        ))}
      </ul>
    </Card>
  );
}
