import type { Metadata } from "next";
import Link from "next/link";
import { ButtonLink, Card, Select } from "@/components/ui";
import { DemoBadge, DemoToggle, EmptyState, PageHeader } from "@/components/crm/ui";
import { can, requireStaff } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { ACTIVITY_TYPE, companyName, label } from "@/lib/crm/labels";
import { wantsDemo } from "@/lib/crm/server";
import { formatDateTime } from "@/lib/utils/format";

export const metadata: Metadata = { title: "CRM — atividades" };

type Row = {
  id: string; type: string; description: string; outcome: string | null; occurred_at: string; next_action_at: string | null; is_demo: boolean;
  company: { id: string; legal_name: string; trade_name: string | null } | null; deal: { id: string; title: string } | null;
  author: { full_name: string } | null;
};

export default async function ActivitiesPage({ searchParams }: { searchParams: Promise<{ tipo?: string; demo?: string; proximos?: string }> }) {
  const session = await requireStaff("crm.read");
  const sp = await searchParams;
  const demo = wantsDemo(sp);
  const tipo = sp.tipo && sp.tipo in ACTIVITY_TYPE ? sp.tipo : "";
  const upcoming = sp.proximos === "1";
  const supabase = await createClient();
  let query = supabase.from("crm_activities")
    .select("id, type, description, outcome, occurred_at, next_action_at, is_demo, company:crm_companies(id, legal_name, trade_name), deal:crm_deals(id, title), author:profiles(full_name)")
    .or("company_id.not.is.null,deal_id.not.is.null").limit(200);
  query = upcoming
    ? query.gte("next_action_at", new Date().toISOString()).order("next_action_at")
    : query.order("occurred_at", { ascending: false });
  if (!demo) query = query.eq("is_demo", false);
  if (tipo) query = query.eq("type", tipo);
  const { data } = await query;
  const rows = (data ?? []) as unknown as Row[];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Histórico de contatos e atividades"
        description="Ligações, visitas, mensagens e reuniões com lojistas e fornecedores, e as mudanças de etapa dos negócios."
        actions={<>
          <DemoToggle path="/admin/crm/atividades" params={{ tipo, proximos: sp.proximos }} on={demo} />
          {can(session, "crm.write") && <ButtonLink href="/admin/crm/editar/atividade/novo" size="sm">Registrar atividade</ButtonLink>}
        </>}
      />
      <form className="flex flex-wrap items-center gap-2">
        {demo && <input type="hidden" name="demo" value="1" />}
        <Select name="tipo" defaultValue={tipo} className="w-48" aria-label="Tipo">
          <option value="">Todos os tipos</option>
          {Object.entries(ACTIVITY_TYPE).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </Select>
        <label className="flex items-center gap-2 text-sm text-neutral-700"><input type="checkbox" name="proximos" value="1" defaultChecked={upcoming} /> Só próximos contatos agendados</label>
        <button className="h-10 rounded-lg bg-navy-900 px-4 text-sm font-medium text-white hover:bg-navy-800">Filtrar</button>
      </form>
      {!rows.length ? <EmptyState title="Nenhuma atividade encontrada" /> : (
        <Card className="divide-y divide-neutral-100">
          {rows.map((a) => (
            <div key={a.id} className="p-4 text-sm">
              <p className="text-xs text-neutral-500">
                {label(ACTIVITY_TYPE, a.type)} · {formatDateTime(a.occurred_at)}{a.author?.full_name ? ` · ${a.author.full_name}` : ""} <DemoBadge show={a.is_demo} />
              </p>
              <p className="mt-0.5 text-xs">
                {a.company && <Link className="text-accent-700 hover:underline" href={`/admin/crm/empresas/${a.company.id}`}>{companyName(a.company)}</Link>}
                {a.company && a.deal && " · "}
                {a.deal && <Link className="text-accent-700 hover:underline" href={`/admin/crm/pipeline/${a.deal.id}`}>{a.deal.title}</Link>}
              </p>
              <p className="mt-1 whitespace-pre-line text-neutral-800">{a.description}</p>
              {a.outcome && <p className="mt-1 text-xs text-neutral-600">Resultado: {a.outcome}</p>}
              {a.next_action_at && <p className="mt-1 text-xs text-accent-700">Próximo contato: {formatDateTime(a.next_action_at)}</p>}
            </div>
          ))}
        </Card>
      )}
    </div>
  );
}
