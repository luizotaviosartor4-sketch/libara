import { NextResponse, type NextRequest } from "next/server";
import { LEAD_FILTERS, leadQuery, readFilters, SUPPLIER_FILTERS, supplierLeadQuery } from "@/app/admin/aquisicao/query";
import { CONTACT_KINDS, IDLE_TIMES, LEGAL_BASES, SUPPLIER_STAGES, type ContactKind, type IdleTime, type LegalBasis, type SupplierStage } from "@/lib/acquisition";
import { can, getSession } from "@/lib/auth/session";
import { CONDITIONS, EVIDENCE, type Condition, type Evidence } from "@/lib/lots";
import { todayBR } from "@/lib/proposals";
import type { Cell, Column, Report } from "@/lib/reports/build";
import { reportSheet } from "@/lib/reports/sheet";
import { createClient } from "@/lib/supabase/server";
import { formatDateTime, formatPhone } from "@/lib/utils/format";
import { formatDocument } from "@/lib/validation/documents";
import { reasonSchema } from "@/lib/validation/acquisition";

export const maxDuration = 60;
const PAGE = 1000, MAX_ROWS = 5000;
const text = (...labels: string[]): Column[] => labels.map((label) => ({ label, kind: "text" }));

/** Exportação autorizada: exige permissão própria e motivo, e só entrega o arquivo depois de registrar. */
export async function POST(request: NextRequest) {
  const session = await getSession();
  const back = (path: string, error: string) => NextResponse.redirect(new URL(`${path}?exportar=${error}`, request.url), 303);
  if (!session) return NextResponse.redirect(new URL("/entrar", request.url), 303);
  const form = await request.formData(), audience = form.get("audience") === "supplier" ? "supplier" : "buyer";
  const path = audience === "supplier" ? "/admin/captacao" : "/admin/aquisicao";
  if (session.profile.kind !== "staff" || !session.profile.is_active || !can(session, "crm.read") || !can(session, "crm.export")) return NextResponse.redirect(new URL("/admin/sem-permissao", request.url), 303);
  const reason = reasonSchema.safeParse(form.get("reason") ?? "");
  if (!reason.success) return back(path, "motivo");
  const get = (k: string) => request.nextUrl.searchParams.get(k) ?? "", db = await createClient();
  const phones = (...n: (string | null)[]) => [...new Set(n.filter((x): x is string => Boolean(x)))].map(formatPhone).join(", ");
  const origin = (l: { source: string | null; obtained_on: string | null; created_at: string | null; legal_basis: string | null; contact_kind: string | null; blocked_at: string | null }): Cell[] => [
    l.source, l.obtained_on ?? l.created_at!.slice(0, 10), LEGAL_BASES[l.legal_basis as LegalBasis]?.label ?? "Não informada", CONTACT_KINDS[l.contact_kind as ContactKind] ?? "Não informado", l.blocked_at ? "Não" : "Sim"];
  const ORIGIN: Column[] = [{ label: "Origem", kind: "text" }, { label: "Dados obtidos em", kind: "date" }, ...text("Base legal", "Contato é", "Pode contatar")];
  let columns: Column[], rows: Cell[][] = [], total = 0, filters: Record<string, string>;
  if (audience === "buyer") {
    const f = readFilters(LEAD_FILTERS, get); filters = f;
    columns = [...text("Loja", "CNPJ", "Responsável pela compra", "Telefones", "E-mail", "Cidade", "UF", "Segmento", "Produtos", "Classificação", "Etapa", "Responsável", "Etiquetas"), { label: "Potencial por mês", kind: "money" }, ...ORIGIN];
    for (let at = 0; at < MAX_ROWS; at += PAGE) {
      const { data, count, error } = await leadQuery(db, f).range(at, at + PAGE - 1);
      if (error && error.code !== "PGRST103") throw new Error(error.message);
      total = count ?? total;
      rows.push(...(data ?? []).map((l): Cell[] => [l.company_name, l.document && formatDocument(l.document), l.blocked_at ? null : l.contact_name, l.blocked_at ? null : phones(l.whatsapp, l.phone), l.blocked_at ? null : l.email, l.city, l.state, l.segment_name, l.products_sold,
        l.rating, l.stage_name, l.owner_name, l.tags!.join(", "), l.purchase_potential, ...origin(l)]));
      if ((data?.length ?? 0) < PAGE) break;
    }
  } else {
    const f = readFilters(SUPPLIER_FILTERS, get); filters = f;
    columns = [...text("Empresa", "CNPJ", "Contato", "Telefones", "E-mail", "Cidade", "UF", "Estoque", "Categoria"), { label: "Quantidade", kind: "qty" }, { label: "Valor desejado", kind: "money" }, ...text("Condição", "Parado há", "Situação do estoque", "Etapa", "Responsável", "Etiquetas"), ...ORIGIN];
    for (let at = 0; at < MAX_ROWS; at += PAGE) {
      const { data, count, error } = await supplierLeadQuery(db, f).range(at, at + PAGE - 1);
      if (error && error.code !== "PGRST103") throw new Error(error.message);
      total = count ?? total;
      rows.push(...(data ?? []).map((l): Cell[] => [l.company_name, l.document && formatDocument(l.document), l.blocked_at ? null : l.contact_name, l.blocked_at ? null : phones(l.whatsapp, l.phone), l.blocked_at ? null : l.email, l.city, l.state, l.products, l.category_name,
        l.quantity, l.asked_value, CONDITIONS[l.condition as Condition] ?? null, IDLE_TIMES[l.idle_time as IdleTime] ?? null, EVIDENCE[l.evidence as Evidence].label, SUPPLIER_STAGES[l.stage as SupplierStage].label, l.owner_name, l.tags!.join(", "), ...origin(l)]));
      if ((data?.length ?? 0) < PAGE) break;
    }
  }
  rows = rows.slice(0, MAX_ROWS);
  if (!rows.length) return back(path, "vazio");
  const { error } = await db.from("data_exports").insert({ audience, filters: Object.fromEntries(Object.entries(filters).filter(([, v]) => v)), rows: rows.length, reason: reason.data });
  if (error) throw new Error(error.message);
  const report: Report = { about: "", facts: [], count: rows.length, title: audience === "buyer" ? "Lojistas em captação" : "Fornecedores em captação", columns, rows: rows.map((cells, i) => ({ id: String(i), cells })), notes: total > rows.length ? [`A planilha traz os primeiros ${rows.length.toLocaleString("pt-BR")} de ${total.toLocaleString("pt-BR")}. Use os filtros para dividir.`] : [], totals: null };
  const file = await reportSheet(report, [`Exportado por ${session.profile.full_name || session.email} em ${formatDateTime(new Date())}`, `Motivo: ${reason.data}`]);
  return new Response(new Uint8Array(file), { headers: {
    "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "Cache-Control": "no-store",
    "Content-Disposition": `attachment; filename="libara-${audience === "buyer" ? "lojistas" : "fornecedores"}-${todayBR()}.xlsx"`,
  } });
}
