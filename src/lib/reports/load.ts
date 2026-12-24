import "server-only";
import { can, type getSession } from "@/lib/auth/session";
import { todayBR } from "@/lib/proposals";
import type { createClient } from "@/lib/supabase/server";
import { financeReport, FINANCE_SHOW, GROUPS, REPORTS, salesReport, stockReport, STOCK_SHOW, teamReport, type FinanceData, type Group, type Report, type ReportId, type SalesData, type StockData, type TeamData } from "./build";
import { readPeriod, type Period } from "./period";

type Session = NonNullable<Awaited<ReturnType<typeof getSession>>>;
export type ReportQuery = { id: ReportId; period: Period; group: Group; owner: string; show: string };
export type Loaded = { report: Report; sales?: SalesData; finance?: FinanceData; team?: TeamData };

export const allowedReports = (session: Session) => REPORTS.filter((r) => r.needs.every((p) => can(session, p)));
export const allowedGroups = (session: Session) => GROUPS.filter((g) => !("needs" in g) || can(session, g.needs));

/** Lê o endereço da tela ou do download. Valor desconhecido ou sem permissão volta para o padrão. */
export function readQuery(session: Session, get: (key: string) => string): ReportQuery | null {
  const reports = allowedReports(session);
  const id = (reports.find((r) => r.id === get("tipo")) ?? reports[0])?.id;
  if (!id) return null;
  const shows: readonly { id: string }[] = id === "estoque" ? STOCK_SHOW : id === "financeiro" ? FINANCE_SHOW : [];
  return {
    id, period: readPeriod(get("periodo"), get("de"), get("ate"), todayBR(), id === "financeiro"),
    group: allowedGroups(session).find((g) => g.id === get("por"))?.id ?? "periodo",
    owner: id === "vendas" && /^[0-9a-f-]{36}$/i.test(get("vendedor")) ? get("vendedor") : "", show: shows.find((s) => s.id === get("mostrar"))?.id ?? "all",
  };
}

export async function loadReport(db: Awaited<ReturnType<typeof createClient>>, session: Session, q: ReportQuery, limit: number): Promise<Loaded> {
  const range = { p_from: q.period.from, p_to: q.period.to };
  const read = <T>(r: { data: unknown; error: { message: string } | null }) => { if (r.error) throw new Error(r.error.message); return r.data as T; };
  switch (q.id) {
    case "vendas": {
      const sales = read<SalesData>(await db.rpc("report_sales", { ...range, p_group: GROUPS.find((g) => g.id === q.group)!.db, ...(q.owner && { p_owner: q.owner }), p_limit: limit }));
      return { sales, report: salesReport(sales, q.group, { customers: can(session, "customers.read"), products: can(session, "products.read") }) };
    }
    case "estoque": return { report: stockReport(read<StockData>(await db.rpc("report_stock", { ...range, p_show: q.show, p_limit: limit })), q.show) };
    case "financeiro": { const finance = read<FinanceData>(await db.rpc("report_finance", { ...range, p_show: q.show, p_limit: limit })); return { finance, report: financeReport(finance, q.show) }; }
    case "equipe": { const team = read<TeamData>(await db.rpc("report_team", range)); return { team, report: teamReport(team) }; }
  }
}
