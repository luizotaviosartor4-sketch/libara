import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/ui/page-header";
import { requireStaff } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { formatDateTime } from "@/lib/utils/format";
import { cleanRaw, type Raw } from "@/lib/pricing/form";
import { loadSimulations } from "../simulation-data";
import { Simulations } from "../simulations";
import { Calculator } from "./calculator";

export const metadata: Metadata = { title: "Calculadora de revenda" };
const ID = /^[0-9a-f-]{36}$/i;

export default async function CalculatorPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const session = await requireStaff("lots.read");
  const sp = await searchParams;
  const simulationId = typeof sp.simulacao === "string" ? sp.simulacao : "";
  const supabase = await createClient();
  let saved: { title: string; version: number; note: string; raw: Raw } | null = null;
  let lotId = typeof sp.lote === "string" ? sp.lote : "";
  if (simulationId) {
    if (!ID.test(simulationId)) notFound();
    const { data, error } = await supabase.from("lot_simulations").select("title, version, inputs, lot_id, created_at, profiles(full_name, email)").eq("id", simulationId).maybeSingle();
    if (error) throw new Error(error.message);
    if (!data) notFound();
    saved = { title: data.title, version: data.version, raw: cleanRaw(data.inputs as Raw), note: `Salva por ${data.profiles?.full_name || String(data.profiles?.email ?? "alguém da equipe")} em ${formatDateTime(data.created_at)}.` };
    lotId = data.lot_id ?? "";
  }
  if (lotId && !ID.test(lotId)) notFound();
  const [lot, simulations] = await Promise.all([
    lotId ? supabase.from("lots").select("id, number, title, quantity, unit, asking_price, min_price, min_order_qty").eq("id", lotId).maybeSingle() : null,
    loadSimulations(supabase, session.userId, lotId || null),
  ]);
  if (lot?.error) throw new Error(lot.error.message);
  const l = lot?.data ?? null;
  if (lotId && !l) notFound();
  const initial: Raw = saved?.raw ?? (l ? {
    quantity: l.quantity === null ? "" : l.quantity.toLocaleString("pt-BR", { maximumFractionDigits: 3 }),
    buyPrice: l.asking_price === null ? "" : l.asking_price.toLocaleString("pt-BR", { minimumFractionDigits: 2 }),
  } : {});
  return (
    <div className="space-y-6">
      <Link href={l ? `/admin/lotes/${l.id}` : "/admin/lotes"} className="back-link">{l ? "Voltar para o lote" : "Voltar para os lotes"}</Link>
      <PageHeader title="Calculadora de revenda" description={l ? `${l.number} · ${l.title}` : "Veja custo, margem e retorno antes de comprar."} />
      <Calculator key={simulationId || lotId || "nova"} initial={initial} saved={saved && { title: saved.title, version: saved.version, note: saved.note }}
        lot={l && { id: l.id, unit: l.unit, quantity: l.quantity, minPrice: l.min_price, minOrder: l.min_order_qty }} />
      <Simulations items={simulations} current={simulationId || undefined} empty={l ? "Nenhuma para este lote ainda." : "As simulações que você salvar sem lote aparecem aqui."} />
    </div>
  );
}
