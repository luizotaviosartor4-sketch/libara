import type { Condition } from "../lots";

/** Preços anotados pela equipe. Só entram na conta os do mesmo produto, na mesma condição e recentes. */
export type Audience = "consumer" | "reseller";
export const AUDIENCES: Record<Audience, string> = { consumer: "Preço para o consumidor", reseller: "Preço de atacado" };
export type MarketPrice = { audience: Audience; equivalent: boolean; seller: string; price: number; pack_qty: number; condition: Condition; observed_on: string };

export const MIN_SOURCES = 3;
export const MAX_AGE_DAYS = 90;
const DAY = 86_400_000;
/** "Novo" e "novo, fora de linha" são comparáveis; as outras condições só com elas mesmas. */
const group = (c: Condition) => (c === "discontinued" ? "new" : c);
const name = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\s+/g, " ").trim();

export const unitPrice = (p: Pick<MarketPrice, "price" | "pack_qty">) => p.price / p.pack_qty;

/** Por que este preço ficou fora da conta; nulo = entrou. "today" no formato 2026-12-31. */
export function excluded(p: MarketPrice, condition: Condition | null, today: string): string | null {
  if (!p.equivalent) return "produto parecido, não o mesmo";
  if (!condition) return "o lote está sem condição";
  if (group(p.condition) !== group(condition)) return "outra condição";
  if (Date.parse(today) - Date.parse(p.observed_on) > MAX_AGE_DAYS * DAY) return `visto há mais de ${MAX_AGE_DAYS} dias`;
  return null;
}

export type Reference = { sources: number; prices: number; reliable: boolean; median: number; min: number; max: number; latest: string };

/** Um preço por vendedor (o mais recente), para uma loja com muitos anúncios não pesar mais que as outras. */
export function reference(list: MarketPrice[], audience: Audience, condition: Condition | null, today: string): Reference | null {
  const used = list.filter((p) => p.audience === audience && !excluded(p, condition, today));
  if (!used.length) return null;
  const bySeller = new Map<string, MarketPrice[]>();
  for (const p of used) {
    const key = name(p.seller), have = bySeller.get(key);
    if (!have || p.observed_on > have[0]!.observed_on) bySeller.set(key, [p]);
    else if (p.observed_on === have[0]!.observed_on) have.push(p);
  }
  const values = [...bySeller.values()].map((ps) => median(ps.map(unitPrice)));
  return {
    sources: values.length, prices: used.length, reliable: values.length >= MIN_SOURCES, median: median(values),
    min: Math.min(...values), max: Math.max(...values), latest: used.map((p) => p.observed_on).sort().at(-1)!,
  };
}

export function median(values: number[]): number {
  const v = [...values].sort((a, b) => a - b), mid = Math.floor(v.length / 2);
  return v.length % 2 ? v[mid]! : (v[mid - 1]! + v[mid]!) / 2;
}
