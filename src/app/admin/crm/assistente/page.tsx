import type { Metadata } from "next";
import { Alert, Card } from "@/components/ui";
import { DemoToggle, PageHeader } from "@/components/crm/ui";
import { requireStaff } from "@/lib/auth/session";
import { aiStatus } from "@/lib/integrations/ai/claude";
import { wantsDemo } from "@/lib/crm/server";
import { AssistantChat } from "./chat";

export const metadata: Metadata = { title: "CRM — assistente de IA" };

export default async function AssistantPage({ searchParams }: { searchParams: Promise<{ demo?: string }> }) {
  await requireStaff("ai.use");
  const sp = await searchParams;
  const demo = wantsDemo(sp);
  const status = aiStatus();

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <PageHeader
        title="Assistente de análise comercial"
        description="Faça perguntas sobre a sua base: o assistente lê um resumo atualizado do CRM (indicadores, oportunidades, pipeline, mercadorias paradas, procuras e diagnósticos) e responde com sugestões."
        actions={<DemoToggle path="/admin/crm/assistente" params={{}} on={demo} />}
      />
      {!status.configured ? (
        <Alert tone="warning" title="Assistente ainda não configurado">
          Para ligar, o administrador precisa criar uma chave na API do Claude (Anthropic) e cadastrar no servidor as variáveis {status.missing.join(" e ")}. O uso da API é cobrado pela Anthropic conforme o volume de perguntas.
        </Alert>
      ) : (
        <>
          <Card className="p-4 text-xs text-neutral-600">
            A cada pergunta, um resumo comercial do CRM (nomes de empresas, cidades, categorias, valores e notas) é enviado à Anthropic para gerar a resposta. E-mails, telefones e documentos não são enviados. As respostas são sugestões: confira os números nas telas do CRM antes de decidir.
          </Card>
          <AssistantChat demo={demo} />
        </>
      )}
    </div>
  );
}
