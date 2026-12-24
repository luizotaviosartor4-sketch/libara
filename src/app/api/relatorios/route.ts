import { NextResponse, type NextRequest } from "next/server";
import { can, getSession } from "@/lib/auth/session";
import { loadReport, readQuery } from "@/lib/reports/load";
import { periodText } from "@/lib/reports/period";
import { reportSheet } from "@/lib/reports/sheet";
import { createClient } from "@/lib/supabase/server";
import { formatDateTime } from "@/lib/utils/format";

export const maxDuration = 60;
const MAX_ROWS = 5000;

/** Planilha do relatório aberto, com os mesmos filtros do endereço da tela. */
export async function GET(request: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.redirect(new URL("/entrar?next=%2Fadmin%2Frelatorios", request.url));
  const params = request.nextUrl.searchParams;
  const staff = session.profile.kind === "staff" && session.profile.is_active && can(session, "reports.view");
  const query = staff ? readQuery(session, (k) => params.get(k) ?? "") : null;
  if (!query) return NextResponse.json({ error: "Você não tem permissão para ver este relatório." }, { status: 403 });
  if (query.period.error) return NextResponse.json({ error: query.period.error }, { status: 400 });
  const db = await createClient();
  const [{ report }, owner] = await Promise.all([loadReport(db, session, query, MAX_ROWS), query.owner ? db.from("profiles").select("full_name").eq("id", query.owner).maybeSingle() : null]);
  const file = await reportSheet(report, [`${periodText(query.period)}, ${report.about.toLowerCase()}${owner?.data ? `, vendedor ${owner.data.full_name}` : ""}`, `Gerado em ${formatDateTime(new Date())}`]);
  return new Response(new Uint8Array(file), { headers: {
    "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "Cache-Control": "no-store",
    "Content-Disposition": `attachment; filename="libara-${query.id}-${query.period.from}-a-${query.period.to}.xlsx"`,
  } });
}
