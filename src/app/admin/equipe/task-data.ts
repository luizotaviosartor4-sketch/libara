import "server-only";
import { createClient } from "@/lib/supabase/server";
import type { Task } from "@/lib/tasks";

export type TaskScope = { assignee?: string; related?: { type: "lead" | "customer" | "supplier" | "supplier_lead"; id: string } };
export const TASK_LIMIT = 200;

/** Tarefas em aberto e as encerradas nos últimos 7 dias, com o nome do cadastro ligado a elas. */
export async function loadTasks({ assignee, related }: TaskScope): Promise<{ tasks: Task[]; openTotal: number }> {
  const supabase = await createClient();
  const base = () => {
    let query = supabase.from("tasks").select("id, title, description, status, priority, assignee_id, created_by, due_at, related_type, related_id", { count: "exact" });
    if (assignee) query = query.eq("assignee_id", assignee);
    if (related) query = query.eq("related_type", related.type).eq("related_id", related.id);
    return query;
  };
  const weekAgo = new Date(Date.now() - 7 * 86_400_000).toISOString();
  const [open, closed] = await Promise.all([
    base().in("status", ["todo", "in_progress"]).order("due_at", { nullsFirst: false }).order("created_at").limit(TASK_LIMIT),
    base().in("status", ["done", "cancelled"]).gte("updated_at", weekAgo).order("updated_at", { ascending: false }).limit(20),
  ]);
  const failed = open.error ?? closed.error;
  if (failed) throw new Error(failed.message);
  const rows = [...open.data!, ...closed.data!];

  // Na ficha do próprio cadastro, repetir o nome não ajuda.
  const ids = (type: string) => (related ? [] : [...new Set(rows.filter((r) => r.related_type === type).map((r) => r.related_id!))]);
  const [leads, customers, suppliers, stock] = [ids("lead"), ids("customer"), ids("supplier"), ids("supplier_lead")];
  const [l, c, s, k] = await Promise.all([
    leads.length ? supabase.from("leads").select("id, company_name").in("id", leads) : null,
    customers.length ? supabase.from("customers").select("id, legal_name, trade_name").in("id", customers) : null,
    suppliers.length ? supabase.from("suppliers").select("id, legal_name, trade_name").in("id", suppliers) : null,
    stock.length ? supabase.from("supplier_leads").select("id, company_name").in("id", stock) : null,
  ]);
  const names = new Map<string, Task["related"]>([
    ...(l?.data ?? []).map((x) => [x.id, { href: `/admin/aquisicao/${x.id}`, side: "buyer", name: x.company_name }] as const),
    ...(c?.data ?? []).map((x) => [x.id, { href: `/admin/clientes/${x.id}`, side: "buyer", name: x.trade_name || x.legal_name }] as const),
    ...(s?.data ?? []).map((x) => [x.id, { href: `/admin/fornecedores/${x.id}`, side: "supplier", name: x.trade_name || x.legal_name }] as const),
    ...(k?.data ?? []).map((x) => [x.id, { href: `/admin/captacao/${x.id}`, side: "supplier", name: x.company_name }] as const),
  ]);
  return {
    openTotal: open.count ?? 0,
    tasks: rows.map(({ related_type: _type, related_id, ...t }) => ({ ...t, related: names.get(related_id ?? "") ?? null })),
  };
}
