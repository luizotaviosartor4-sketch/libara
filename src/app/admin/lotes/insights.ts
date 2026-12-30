import "server-only";
import type { createClient } from "@/lib/supabase/server";
import type { Database } from "@/types/database";
import { can, type Session } from "@/lib/auth/session";
import type { Condition } from "@/lib/lots";
import { matchBuyer, wants, type Buyer, type Match, type Offer } from "@/lib/match/match";
import { reference, type MarketPrice, type Reference } from "@/lib/match/prices";
import { readWeights, scoreLot, type Score } from "@/lib/match/score";
import { readCalc, type Raw, type Results } from "@/lib/pricing/form";
import { todayBR } from "@/lib/proposals";

type Client = Awaited<ReturnType<typeof createClient>>;
type LotRow = Database["public"]["Views"]["v_lots"]["Row"];
/** O que a nota e a combinação leem do lote. */
export type InsightLot = Pick<LotRow, "id" | "category_id" | "quantity" | "asking_price" | "min_price" | "min_order_qty" | "condition" | "state" | "evidence" | "description" | "brand" | "gtin" | "freight" | "payment_terms" | "restrictions" | "blocked_channels" | "blocked_states" | "blocked_cities" | "resale_rule" | "available_until" | "expires_on" | "blockers">;
export type SavedPrice = MarketPrice & { id: string; lot_id: string; url: string | null; freight: number | null; variant: string | null; note: string | null; created_by: string };
export type Insight = { offer: Offer; score: Score; consumer: Reference | null; reseller: Reference | null; prices: SavedPrice[] };

/** Junta, de uma vez, tudo o que as notas de vários lotes precisam. */
export async function loadInsights(supabase: Client, lots: InsightLot[]): Promise<Map<string, Insight>> {
  const ids = lots.map((l) => l.id!), today = todayBR();
  if (!ids.length) return new Map();
  const [prices, sims, changed, files, demand, weights, categories] = await Promise.all([
    supabase.from("market_prices").select("id, lot_id, audience, equivalent, seller, url, price, pack_qty, freight, condition, variant, note, observed_on, created_by").in("lot_id", ids).order("observed_on", { ascending: false }).order("created_at", { ascending: false }),
    supabase.from("lot_simulations").select("lot_id, inputs, results, created_at").in("lot_id", ids).order("created_at", { ascending: false }),
    supabase.from("lot_events").select("lot_id, created_at").eq("kind", "edited").in("lot_id", ids).or("changes->asking_price.not.is.null,changes->quantity.not.is.null"),
    supabase.from("lot_files").select("lot_id, kind").in("lot_id", ids),
    supabase.rpc("buyer_demand"),
    supabase.from("settings").select("value").eq("key", "lot_score").maybeSingle(),
    supabase.from("categories").select("id, parent_id"),
  ]);
  const failed = [prices, sims, changed, files, demand, weights, categories].find((r) => r.error)?.error;
  if (failed) throw new Error(failed.message);

  const parent = new Map(categories.data!.map((c) => [c.id, c.parent_id]));
  const path = (id: string | null) => { const out: string[] = []; for (let c = id; c && !out.includes(c); c = parent.get(c) ?? null) out.push(c); return out; };
  const w = readWeights(weights.data?.value), profiles = demand.data!;

  return new Map(lots.map((l) => {
    const mine = prices.data!.filter((p) => p.lot_id === l.id) as SavedPrice[], condition = l.condition as Condition | null;
    const consumer = reference(mine, "consumer", condition, today), reseller = reference(mine, "reseller", condition, today);
    // Vale a simulação mais nova feita depois da última mudança de preço ou quantidade, com preço que o fornecedor aceita.
    const since = changed.data!.filter((e) => e.lot_id === l.id).reduce((m, e) => (e.created_at > m ? e.created_at : m), "");
    const floor = l.min_price ?? l.asking_price ?? Infinity;
    const sim = sims.data!.filter((s) => s.lot_id === l.id && s.created_at >= since)
      .map((s) => ({ input: readCalc(s.inputs as Raw).input, base: (s.results as unknown as Results).base })).find((s) => s.input.buyPrice >= floor);
    const offer: Offer = {
      categoryPath: path(l.category_id), quantity: l.quantity, asking_price: l.asking_price, min_order_qty: l.min_order_qty, condition: l.condition, state: l.state, freight: l.freight,
      payment_terms: l.payment_terms, restrictions: l.restrictions, blocked_channels: l.blocked_channels!, blocked_states: l.blocked_states!, blocked_cities: l.blocked_cities!, resale_rule: l.resale_rule, evidence: l.evidence!, contributionPct: sim?.base.contributionPct ?? null, turnoverDays: sim?.input.turnoverDays ?? null,
    };
    const have = files.data!.filter((f) => f.lot_id === l.id);
    const score = scoreLot({
      ...l, evidence: l.evidence!, blockers: l.blockers!.filter((b) => b !== "O estoque ainda não foi confirmado"), today, consumer, reseller,
      photos: have.filter((f) => f.kind === "photo").length, documents: have.filter((f) => f.kind === "document").length,
      simulation: sim ? { contributionPct: sim.base.contributionPct, turnoverDays: sim.input.turnoverDays, taxesMissing: sim.input.saleTaxPct === null || sim.input.buyTaxPct === null } : null,
      interested: profiles.length ? profiles.filter((p) => wants(offer, p)).length : null,
    }, w);
    return [l.id!, { offer, score, consumer, reseller, prices: mine }];
  }));
}

export const INSIGHT_COLUMNS = "id, category_id, quantity, asking_price, min_price, min_order_qty, condition, state, evidence, description, brand, gtin, freight, payment_terms, restrictions, blocked_channels, blocked_states, blocked_cities, resale_rule, available_until, expires_on, blockers" as const;

type BuyerRow = Database["public"]["Views"]["v_buyers"]["Row"];
export type RankedBuyer = { id: string; name: string; place: string; href: string; client: boolean; /** pediu para ser avisada de oportunidades */ alerts: boolean; owner: string | null; match: Match };
export const MAX_BUYERS = 1000;
export const asBuyer = (b: BuyerRow): Buyer => ({
  category_ids: b.category_ids!, conditions: b.conditions!, states: b.states!, channels: b.channels!, budget: b.budget, min_quantity: b.min_quantity,
  city: b.city, state: b.state, target_margin_pct: b.target_margin_pct, max_turnover_days: b.max_turnover_days, freight: b.freight, payment_terms: b.payment_terms,
});
/** As lojas que esta pessoa pode ver e que podem receber oferta. */
export async function loadBuyers(supabase: Client): Promise<{ rows: BuyerRow[]; total: number }> {
  const { data, count, error } = await supabase.from("v_buyers").select("*", { count: "exact" }).eq("available", true).order("updated_at", { ascending: false }).limit(MAX_BUYERS);
  if (error) throw new Error(error.message);
  return { rows: data, total: count ?? data.length };
}
export const rankBuyer = (offer: Offer, b: BuyerRow, people: Map<string, string>): RankedBuyer => ({
  id: b.id!, name: b.name ?? "Loja", place: [b.city, b.state].filter(Boolean).join(" / "), client: b.customer_id !== null, alerts: b.alerts === true,
  href: b.customer_id ? `/admin/clientes/${b.customer_id}` : `/admin/aquisicao/${b.lead_id}`, owner: (b.owner_id && people.get(b.owner_id)) || null, match: matchBuyer(offer, asBuyer(b)),
});
/** Quem não vê leads nem clientes (estoque) vê a nota, mas não a lista de lojas. */
export const seesBuyers = (session: Session) => can(session, "crm.read") || can(session, "customers.read");
