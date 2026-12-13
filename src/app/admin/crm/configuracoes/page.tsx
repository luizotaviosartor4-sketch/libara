import type { Metadata } from "next";
import { Check, Minus } from "lucide-react";
import { Alert, Card } from "@/components/ui";
import { PageHeader, SectionTitle, Table } from "@/components/crm/ui";
import { DemoControls } from "@/components/crm/forms";
import { requireStaff } from "@/lib/auth/session";
import { STAFF_ROLE_LABEL, type StaffRole } from "@/lib/auth/permissions";
import { createClient } from "@/lib/supabase/server";
import { aiStatus } from "@/lib/integrations/ai/claude";

export const metadata: Metadata = { title: "CRM — configurações" };

const CRM_PERMS = ["crm.read", "crm.write", "crm.manage_goals", "crm.commissions", "crm.export", "crm.admin", "ai.use"] as const;
const ROLES: StaffRole[] = ["admin", "manager", "sales", "inventory", "finance"];

export default async function CrmSettingsPage() {
  await requireStaff("crm.admin");
  const supabase = await createClient();
  const demoTables = ["crm_companies", "crm_offers", "crm_demands", "crm_deals", "crm_matches", "crm_activities", "crm_tasks", "crm_representatives", "crm_team_members"];
  const [perms, grants, ...counts] = await Promise.all([
    supabase.from("permissions").select("code, description").in("code", [...CRM_PERMS]),
    supabase.from("role_permissions").select("role, permission_code").in("permission_code", [...CRM_PERMS]),
    ...demoTables.map((t) => supabase.from(t).select("id", { count: "exact", head: true }).eq("is_demo", true)),
  ]);
  const demoCount = counts.reduce((s, r) => s + (r.count ?? 0), 0);
  const granted = new Set((grants.data ?? []).map((g: { role: string; permission_code: string }) => `${g.role}:${g.permission_code}`));
  const describe = new Map((perms.data ?? []).map((p: { code: string; description: string }) => [p.code, p.description]));
  const ai = aiStatus();

  return (
    <div className="space-y-8">
      <PageHeader title="Configurações do CRM" description="Dados de demonstração, quem pode fazer o quê e integrações." />

      <section className="space-y-3">
        <SectionTitle>Dados de demonstração</SectionTitle>
        <Card className="space-y-3 p-5 text-sm text-neutral-700">
          <p>
            Os dados de demonstração servem para testar o CRM sem misturar com a sua base real. Todos ficam marcados com <strong>[DEMO]</strong>,
            não entram nos indicadores (a não ser que você ligue “incluir demonstração”) e podem ser apagados de uma vez.
          </p>
          <p>Registros de demonstração hoje: <strong>{demoCount}</strong>.</p>
          <DemoControls hasDemo={demoCount > 0} />
        </Card>
      </section>

      <section className="space-y-3">
        <SectionTitle>Permissões do CRM por perfil</SectionTitle>
        <p className="text-sm text-neutral-600">
          Cada pessoa da equipe entra com o próprio login. O que ela vê e pode alterar depende do perfil, e a regra vale no banco de dados, não só na tela.
          Permissões individuais podem ser dadas ou tiradas em Equipe e permissões.
        </p>
        {grants.error ? (
          <Alert tone="warning">Não foi possível ler a tabela de permissões agora.</Alert>
        ) : (
          <Table head={["Permissão", ...ROLES.map((r) => STAFF_ROLE_LABEL[r])]}>
            {CRM_PERMS.map((code) => (
              <tr key={code} className="border-t border-neutral-100">
                <td className="px-3 py-2">
                  <div className="font-medium text-navy-900">{describe.get(code) ?? code}</div>
                  <div className="text-xs text-neutral-500">{code}</div>
                </td>
                {ROLES.map((role) => {
                  const on = role === "admin" || granted.has(`${role}:${code}`);
                  return (
                    <td key={role} className="px-3 py-2 text-center">
                      {on ? <Check className="mx-auto size-4 text-accent-600" aria-label="sim" /> : <Minus className="mx-auto size-4 text-neutral-300" aria-label="não" />}
                    </td>
                  );
                })}
              </tr>
            ))}
          </Table>
        )}
      </section>

      <section className="space-y-3">
        <SectionTitle>Integrações</SectionTitle>
        <Card className="space-y-2 p-5 text-sm text-neutral-700">
          <p>
            <strong>Assistente de IA (Claude, da Anthropic):</strong>{" "}
            {ai.configured ? "configurado." : `não configurado. Faltam as variáveis ${ai.missing.join(" e ")} no servidor.`}
          </p>
          <p>
            <strong>Cópia de segurança:</strong> em Relatórios há a exportação completa do CRM (arquivo JSON) e planilhas CSV por cadastro.
            Backups automáticos diários do banco dependem do plano pago do Supabase.
          </p>
        </Card>
      </section>
    </div>
  );
}
