import type { Metadata } from "next";
import Link from "next/link";
import { Badge, ButtonLink, Select } from "@/components/ui";
import { TaskStatusSelect } from "@/components/crm/forms";
import { DemoBadge, DemoToggle, PageHeader, Table } from "@/components/crm/ui";
import { can, requireStaff } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { AREA, PRIORITY, TASK_STATUS, companyName, label } from "@/lib/crm/labels";
import { todaySP } from "@/lib/crm/format";
import { wantsDemo } from "@/lib/crm/server";
import { formatDate } from "@/lib/utils/format";

export const metadata: Metadata = { title: "CRM — tarefas" };

type Row = {
  id: string; title: string; status: string; priority: string; area: string; due_date: string | null; is_demo: boolean;
  assignee: { id: string; name: string } | null; company: { id: string; legal_name: string; trade_name: string | null } | null; deal: { id: string; title: string } | null;
};

export default async function TasksPage({ searchParams }: { searchParams: Promise<{ resp?: string; area?: string; status?: string; demo?: string }> }) {
  const session = await requireStaff("crm.read");
  const sp = await searchParams;
  const demo = wantsDemo(sp);
  const area = sp.area && sp.area in AREA ? sp.area : "";
  const status = sp.status === "all" || (sp.status && sp.status in TASK_STATUS) ? sp.status : "open";
  const resp = sp.resp && /^[0-9a-f-]{36}$/i.test(sp.resp) ? sp.resp : "";
  const supabase = await createClient();
  let query = supabase.from("crm_tasks")
    .select("id, title, status, priority, area, due_date, is_demo, assignee:crm_team_members(id, name), company:crm_companies(id, legal_name, trade_name), deal:crm_deals(id, title)")
    .order("due_date", { ascending: true, nullsFirst: false }).limit(300);
  if (!demo) query = query.eq("is_demo", false);
  if (status === "open") query = query.in("status", ["todo", "doing"]);
  else if (status !== "all") query = query.eq("status", status!);
  if (area) query = query.eq("area", area);
  if (resp) query = query.eq("assignee_id", resp);
  let teamQ = supabase.from("crm_team_members").select("id, name").eq("active", true).order("name");
  if (!demo) teamQ = teamQ.eq("is_demo", false);
  const [{ data }, { data: team }] = await Promise.all([query, teamQ]);
  const rows = (data ?? []) as unknown as Row[];
  const today = todaySP();
  const write = can(session, "crm.write");

  return (
    <div className="space-y-6">
      <PageHeader
        title="Tarefas da equipe"
        description="Quem faz o quê e até quando. Tarefas podem estar ligadas a uma empresa ou a um negócio."
        actions={<>
          <DemoToggle path="/admin/crm/tarefas" params={{ resp, area, status: sp.status }} on={demo} />
          {write && <ButtonLink href="/admin/crm/editar/tarefa/novo" size="sm">Nova tarefa</ButtonLink>}
        </>}
      />
      <form className="grid gap-2 sm:grid-cols-[200px_180px_180px_auto]">
        {demo && <input type="hidden" name="demo" value="1" />}
        <Select name="resp" defaultValue={resp} aria-label="Responsável">
          <option value="">Todos os responsáveis</option>
          {(team ?? []).map((m: { id: string; name: string }) => <option key={m.id} value={m.id}>{m.name}</option>)}
        </Select>
        <Select name="area" defaultValue={area} aria-label="Área">
          <option value="">Todas as áreas</option>
          {Object.entries(AREA).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </Select>
        <Select name="status" defaultValue={status} aria-label="Status">
          <option value="open">Abertas</option>
          {Object.entries(TASK_STATUS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          <option value="all">Todas</option>
        </Select>
        <button className="h-10 rounded-lg bg-navy-900 px-4 text-sm font-medium text-white hover:bg-navy-800">Filtrar</button>
      </form>
      <Table head={["Tarefa", "Responsável", "Área", "Prazo", "Prioridade", "Status"]} empty={!rows.length}>
        {rows.map((t) => {
          const late = t.due_date && t.due_date < today && (t.status === "todo" || t.status === "doing");
          return (
            <tr key={t.id} className="hover:bg-neutral-50">
              <td className="px-4 py-3">
                <Link href={`/admin/crm/editar/tarefa/${t.id}`} className="font-medium text-navy-950 hover:underline">{t.title}</Link> <DemoBadge show={t.is_demo} />
                <p className="text-xs text-neutral-500">
                  {t.company && <Link className="hover:underline" href={`/admin/crm/empresas/${t.company.id}`}>{companyName(t.company)}</Link>}
                  {t.company && t.deal && " · "}
                  {t.deal && <Link className="hover:underline" href={`/admin/crm/pipeline/${t.deal.id}`}>{t.deal.title}</Link>}
                </p>
              </td>
              <td className="px-4 py-3 text-neutral-700">{t.assignee?.name ?? "—"}</td>
              <td className="px-4 py-3 text-neutral-700">{label(AREA, t.area)}</td>
              <td className={`px-4 py-3 ${late ? "font-medium text-amber-700" : "text-neutral-700"}`}>{formatDate(t.due_date)}{late ? " (atrasada)" : ""}</td>
              <td className="px-4 py-3"><Badge tone={t.priority === "urgent" ? "red" : t.priority === "high" ? "amber" : "neutral"}>{label(PRIORITY, t.priority)}</Badge></td>
              <td className="px-4 py-3">{write ? <TaskStatusSelect id={t.id} status={t.status} /> : label(TASK_STATUS, t.status)}</td>
            </tr>
          );
        })}
      </Table>
    </div>
  );
}
