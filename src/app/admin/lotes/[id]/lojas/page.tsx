import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Alert, Badge, Card } from "@/components/ui";
import { PageHeader } from "@/components/ui/page-header";
import { requireStaff } from "@/lib/auth/session";
import { byFit } from "@/lib/match/match";
import { createClient } from "@/lib/supabase/server";
import { INSIGHT_COLUMNS, loadBuyers, loadInsights, MAX_BUYERS, rankBuyer, seesBuyers, type RankedBuyer } from "../../insights";
import { FIT_NOTE, MatchItem } from "../../match-parts";

export const metadata: Metadata = { title: "Lojas que combinam" };

export default async function BuyersForLotPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ minhas?: string | string[] }> }) {
  const session = await requireStaff("lots.read");
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id) || !seesBuyers(session)) notFound();
  const mine = (await searchParams).minhas === "1";
  const supabase = await createClient();
  const [lot, buyers, team] = await Promise.all([
    supabase.from("v_lots").select(`${INSIGHT_COLUMNS}, number, title, status`).eq("id", id).maybeSingle(), loadBuyers(supabase),
    supabase.from("profiles").select("id, full_name").eq("kind", "staff"),
  ]);
  const failed = lot.error ?? team.error;
  if (failed) throw new Error(failed.message);
  if (!lot.data) notFound();
  const { offer } = (await loadInsights(supabase, [lot.data])).get(id)!;
  const people = new Map(team.data!.map((p) => [p.id, p.full_name]));
  const list = buyers.rows.filter((b) => !mine || b.owner_id === session.userId).map((b) => rankBuyer(offer, b, people)).sort((a, b) => byFit(a.match, b.match));
  const fits = list.filter((b) => !b.match.blocked.length), out = list.filter((b) => b.match.blocked.length);
  const Item = ({ b }: { b: RankedBuyer }) => (
    <MatchItem title={b.name} note={[b.place, b.owner && `Com ${b.owner}`, b.alerts && "Pediu para receber oportunidades"].filter(Boolean).join(" · ") || "Cidade não informada"} href={b.href} link="Abrir a ficha da loja" match={b.match} badge={<Badge tone={b.client ? "green" : "neutral"}>{b.client ? "Cliente" : "Lead"}</Badge>} />
  );
  const tab = (on: boolean, href: string, label: string) => <Link href={href} aria-current={on ? "page" : undefined} className={`grid h-10 place-items-center rounded-xl px-3.5 text-sm font-medium transition active:scale-95 ${on ? "bg-accent-500 text-navy-950" : "bg-white/10 text-navy-100 ring-1 ring-inset ring-white/10 hover:bg-white/15"}`}>{label}</Link>;
  return (
    <div className="space-y-6 lg:max-w-4xl">
      <Link href={`/admin/lotes/${id}`} className="back-link">Voltar para o lote</Link>
      <PageHeader title="Lojas que combinam" description={`${lot.data.number} · ${lot.data.title}`}>
        <nav aria-label="Filtro" className="flex gap-2">{tab(!mine, `/admin/lotes/${id}/lojas`, "Todas")}{tab(mine, `/admin/lotes/${id}/lojas?minhas=1`, "Minhas")}</nav>
      </PageHeader>
      {(lot.data.status !== "published" || lot.data.blockers!.length > 0) && <Alert tone="warning" title="Ainda não ofereça este lote">{lot.data.blockers!.length ? `${lot.data.blockers!.join(". ")}.` : "Ele não está publicado. Use a lista só para planejar."}</Alert>}
      <Card key={String(mine)} className="p-5">
        <h2 className="font-semibold text-navy-950">{fits.length ? `${fits.length} ${fits.length === 1 ? "loja pode" : "lojas podem"} querer este lote` : "Nenhuma loja combina hoje"}</h2>
        {fits.length ? <ul className="stagger-list mt-1 divide-y divide-neutral-100">{fits.map((b) => <Item key={b.id} b={b} />)}</ul>
          : <p className="mt-1 text-sm text-neutral-600">{list.length ? "Veja abaixo o que impede cada uma." : "Entram aqui as lojas com o cartão “O que a loja procura” preenchido na ficha."}</p>}
        <p className="mt-2 border-t border-neutral-100 pt-3 text-xs leading-relaxed text-neutral-600">{FIT_NOTE}{buyers.total > MAX_BUYERS && ` Comparadas as ${MAX_BUYERS.toLocaleString("pt-BR")} lojas atualizadas por último, de ${buyers.total.toLocaleString("pt-BR")}.`}</p>
      </Card>
      {out.length > 0 && (
        <details><summary className="min-h-10 cursor-pointer py-2 text-sm font-medium text-neutral-800">Não servem para este lote ({out.length})</summary>
          <Card className="px-5 py-1"><ul className="divide-y divide-neutral-100">{out.map((b) => <Item key={b.id} b={b} />)}</ul></Card></details>
      )}
    </div>
  );
}
