import type { Metadata } from "next";
import Link from "next/link";
import { Badge, ButtonLink, Select } from "@/components/ui";
import { CommissionActions } from "@/components/crm/forms";
import { DemoBadge, DemoToggle, PageHeader, SectionTitle, Table } from "@/components/crm/ui";
import { can, requireStaff } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { COMMISSION_STATUS, label } from "@/lib/crm/labels";
import { wantsDemo } from "@/lib/crm/server";
import { formatBRL, formatDate, formatPhone } from "@/lib/utils/format";

export const metadata: Metadata = { title: "CRM — representantes e comissões" };

type Rep = { id: string; name: string; email: string | null; phone: string | null; region: string | null; states: string[]; commission_rate: number; commission_base: string; active: boolean; is_demo: boolean };
type Perf = { kind: string; person_id: string; companies: number; deals_open: number; pipeline_value: number | null; won_count: number; won_value: number | null; conversion: number | null };
type Commission = {
  id: string; base: string; base_amount: number; rate: number; amount: number; status: string; approved_at: string | null; paid_at: string | null; created_at: string; is_demo: boolean;
  representative: { name: string } | null; deal: { id: string; title: string; closed_at: string | null } | null;
};

export default async function RepresentativesPage({ searchParams }: { searchParams: Promise<{ demo?: string; status?: string }> }) {
  const session = await requireStaff("crm.read");
  const sp = await searchParams;
  const demo = wantsDemo(sp);
  const seeCommissions = can(session, "crm.commissions");
  const status = sp.status && sp.status in COMMISSION_STATUS ? sp.status : "";
  const supabase = await createClient();
  let rq = supabase.from("crm_representatives").select("*").order("active", { ascending: false }).order("name");
  if (!demo) rq = rq.eq("is_demo", false);
  let cq = supabase.from("crm_commissions")
    .select("id, base, base_amount, rate, amount, status, approved_at, paid_at, created_at, is_demo, representative:crm_representatives(name), deal:crm_deals(id, title, closed_at)")
    .order("created_at", { ascending: false }).limit(300);
  if (!demo) cq = cq.eq("is_demo", false);
  if (status) cq = cq.eq("status", status);
  const [{ data: reps }, { data: perf }, commissions] = await Promise.all([
    rq, supabase.rpc("crm_performance", { p_include_demo: demo, p_from: null, p_to: null }),
    seeCommissions ? cq : Promise.resolve({ data: [] as Commission[] }),
  ]);
  const perfBy = new Map(((perf ?? []) as Perf[]).filter((p) => p.kind === "representative").map((p) => [p.person_id, p]));
  const list = (commissions.data ?? []) as unknown as Commission[];
  const sum = (s: string) => list.filter((c) => c.status === s).reduce((t, c) => t + Number(c.amount), 0);

  return (
    <div className="space-y-8">
      <PageHeader
        title="Representantes e comissões"
        description="Representantes comerciais, a regra de comissão de cada um e as comissões geradas pelos negócios ganhos."
        actions={<>
          <DemoToggle path="/admin/crm/representantes" params={{ status }} on={demo} />
          {seeCommissions && <ButtonLink href="/admin/crm/editar/representante/novo" size="sm">Novo representante</ButtonLink>}
        </>}
      />
      <section className="space-y-3">
        <SectionTitle>Representantes</SectionTitle>
        <Table head={["Representante", "Atuação", "Comissão", "Empresas", "Pipeline", "Ganhos 90 dias", "Conversão"]} empty={!reps?.length}>
          {(reps as Rep[] | null)?.map((r) => {
            const p = perfBy.get(r.id);
            return (
              <tr key={r.id} className="hover:bg-neutral-50">
                <td className="px-4 py-3">
                  {seeCommissions ? <Link className="font-medium text-navy-950 hover:underline" href={`/admin/crm/editar/representante/${r.id}`}>{r.name}</Link> : <span className="font-medium text-navy-950">{r.name}</span>}{" "}
                  <DemoBadge show={r.is_demo} /> {!r.active && <Badge>Inativo</Badge>}
                  <p className="text-xs text-neutral-500">{[r.email, r.phone && formatPhone(r.phone)].filter(Boolean).join(" · ")}</p>
                </td>
                <td className="px-4 py-3 text-neutral-700">{[r.region, r.states?.join(", ")].filter(Boolean).join(" · ") || "—"}</td>
                <td className="px-4 py-3 text-neutral-700">{String(r.commission_rate).replace(".", ",")}% {r.commission_base === "margin" ? "da margem" : "do valor"}</td>
                <td className="px-4 py-3 tabular-nums text-neutral-700">{p?.companies ?? 0}</td>
                <td className="px-4 py-3 tabular-nums text-neutral-700">{p?.deals_open ?? 0} · {formatBRL(p?.pipeline_value ?? 0)}</td>
                <td className="px-4 py-3 tabular-nums text-neutral-700">{p?.won_count ?? 0} · {formatBRL(p?.won_value ?? 0)}</td>
                <td className="px-4 py-3 tabular-nums text-neutral-700">{p?.conversion !== null && p?.conversion !== undefined ? `${String(p.conversion).replace(".", ",")}%` : "—"}</td>
              </tr>
            );
          })}
        </Table>
      </section>

      {seeCommissions ? (
        <section className="space-y-3">
          <SectionTitle action={
            <form className="flex items-center gap-2">
              {demo && <input type="hidden" name="demo" value="1" />}
              <Select name="status" defaultValue={status} className="h-8 w-40 py-0" aria-label="Status">
                <option value="">Todos os status</option>
                {Object.entries(COMMISSION_STATUS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </Select>
              <button className="h-8 rounded-lg bg-navy-900 px-3 text-xs font-medium text-white">Filtrar</button>
            </form>
          }>Comissões</SectionTitle>
          {list.length > 0 && (
            <p className="text-sm text-neutral-600">Pendentes {formatBRL(sum("pending"))} · aprovadas a pagar {formatBRL(sum("approved"))} · pagas {formatBRL(sum("paid"))}</p>
          )}
          <Table head={["Negócio", "Representante", "Cálculo", "Valor", "Status", "Ações"]} empty={!list.length}>
            {list.map((c) => (
              <tr key={c.id} className="hover:bg-neutral-50">
                <td className="px-4 py-3">{c.deal ? <Link className="font-medium text-navy-950 hover:underline" href={`/admin/crm/pipeline/${c.deal.id}`}>{c.deal.title}</Link> : "—"} <DemoBadge show={c.is_demo} />
                  <p className="text-xs text-neutral-500">Ganho em {formatDate(c.deal?.closed_at)}</p></td>
                <td className="px-4 py-3 text-neutral-700">{c.representative?.name ?? "—"}</td>
                <td className="px-4 py-3 text-xs text-neutral-600">{String(c.rate).replace(".", ",")}% de {formatBRL(c.base_amount)} ({c.base === "margin" ? "margem" : "valor"})</td>
                <td className="px-4 py-3 font-semibold tabular-nums text-navy-950">{formatBRL(c.amount)}</td>
                <td className="px-4 py-3"><Badge tone={c.status === "paid" ? "green" : c.status === "approved" ? "blue" : c.status === "cancelled" ? "neutral" : "amber"}>{label(COMMISSION_STATUS, c.status)}</Badge>
                  {c.paid_at && <p className="text-xs text-neutral-500">em {formatDate(c.paid_at)}</p>}</td>
                <td className="px-4 py-3"><CommissionActions id={c.id} status={c.status} /></td>
              </tr>
            ))}
          </Table>
        </section>
      ) : (
        <p className="text-sm text-neutral-500">Os valores de comissão só aparecem para quem tem a permissão de comissões.</p>
      )}
    </div>
  );
}
