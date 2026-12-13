import { NextResponse, type NextRequest } from "next/server";
import { can, getSession } from "@/lib/auth/session";
import type { Permission } from "@/lib/auth/permissions";
import { createClient } from "@/lib/supabase/server";

/** Exportações do CRM: CSV por cadastro (abre no Excel) e cópia completa em JSON. */
const EXPORTS: Record<string, { table: string; label: string; select: string; permission?: Permission; demoColumn?: boolean }> = {
  empresas: { table: "crm_companies", label: "empresas", select: "*" },
  contatos: { table: "crm_contacts", label: "contatos", select: "*" },
  diagnosticos: { table: "crm_diagnostics", label: "diagnosticos", select: "*" },
  mercadorias: { table: "crm_offers", label: "mercadorias", select: "*" },
  procurados: { table: "crm_demands", label: "procurados", select: "*" },
  oportunidades: { table: "crm_matches", label: "oportunidades", select: "id, offer_id, demand_id, score, status, reasons, warnings, matched_quantity, estimated_value, estimated_margin, discard_reason, deal_id, is_demo, generated_at" },
  negocios: { table: "crm_deals", label: "negocios", select: "*" },
  atividades: { table: "crm_activities", label: "atividades", select: "*" },
  tarefas: { table: "crm_tasks", label: "tarefas", select: "*" },
  representantes: { table: "crm_representatives", label: "representantes", select: "*" },
  comissoes: { table: "crm_commissions", label: "comissoes", select: "*", permission: "crm.commissions" },
  equipe: { table: "crm_team_members", label: "equipe", select: "*" },
  indicadores: { table: "crm_kpis", label: "indicadores", select: "*" },
  medicoes: { table: "crm_kpi_entries", label: "medicoes", select: "*" },
};

function csvCell(v: unknown): string {
  if (v === null || v === undefined) return "";
  let s = Array.isArray(v) ? v.join(", ") : typeof v === "object" ? JSON.stringify(v) : String(v);
  // Evita que o Excel interprete o conteúdo como fórmula.
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[";\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

function toCSV(rows: Record<string, unknown>[]): string {
  if (!rows.length) return "﻿";
  const cols = Object.keys(rows[0] ?? {});
  return "﻿" + [cols.join(";"), ...rows.map((r) => cols.map((c) => csvCell(r[c])).join(";"))].join("\r\n");
}

async function fetchAll(supabase: Awaited<ReturnType<typeof createClient>>, table: string, select: string, demo: boolean) {
  const out: Record<string, unknown>[] = [];
  for (let from = 0; from < 100000; from += 1000) {
    let q = supabase.from(table).select(select).order("created_at", { ascending: true }).range(from, from + 999);
    if (!demo) q = q.eq("is_demo", false);
    const { data, error } = await q;
    if (error) throw error;
    out.push(...((data ?? []) as unknown as Record<string, unknown>[]));
    if (!data || data.length < 1000) break;
  }
  return out;
}

export async function GET(req: NextRequest, { params }: { params: Promise<{ entity: string }> }) {
  const session = await getSession();
  if (!session || session.profile.kind !== "staff" || !session.profile.is_active || !can(session, "crm.export")) {
    return NextResponse.json({ error: "Sem permissão para exportar." }, { status: 403 });
  }
  const { entity } = await params;
  const demo = req.nextUrl.searchParams.get("demo") === "1";
  const supabase = await createClient();
  const stamp = new Date().toISOString().slice(0, 10);

  try {
    if (entity === "backup") {
      const backup: Record<string, unknown> = { gerado_em: new Date().toISOString(), inclui_demonstracao: demo };
      for (const [key, e] of Object.entries(EXPORTS)) {
        if (e.permission && !can(session, e.permission)) continue;
        backup[key] = await fetchAll(supabase, e.table, e.select, demo);
      }
      await supabase.rpc("log_action", { p_action: "crm.export", p_entity: "crm", p_entity_id: null, p_metadata: { kind: "backup", demo } });
      return new NextResponse(JSON.stringify(backup, null, 2), {
        headers: {
          "Content-Type": "application/json; charset=utf-8",
          "Content-Disposition": `attachment; filename="libara-crm-backup-${stamp}.json"`,
          "Cache-Control": "no-store",
        },
      });
    }
    const e = EXPORTS[entity];
    if (!e) return NextResponse.json({ error: "Exportação desconhecida." }, { status: 404 });
    if (e.permission && !can(session, e.permission)) return NextResponse.json({ error: "Sem permissão." }, { status: 403 });
    const rows = await fetchAll(supabase, e.table, e.select, demo);
    await supabase.rpc("log_action", { p_action: "crm.export", p_entity: e.table, p_entity_id: null, p_metadata: { rows: rows.length, demo } });
    return new NextResponse(toCSV(rows), {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="libara-crm-${e.label}-${stamp}.csv"`,
        "Cache-Control": "no-store",
      },
    });
  } catch {
    return NextResponse.json({ error: "Não foi possível gerar a exportação." }, { status: 500 });
  }
}
