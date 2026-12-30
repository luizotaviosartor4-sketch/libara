import "server-only";
import { cache } from "react";
import { can, type Session } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { recentIds, type Cart } from "./store";

/** Lojista que pode comprar agora: aprovado e com a loja aberta. */
export const storeIsOpen = cache(async (): Promise<boolean> => {
  const { data, error } = await (await createClient()).rpc("store_is_open");
  if (error) throw new Error(error.message);
  return data;
});
/** Formulários públicos de captação: a equipe liga e desliga em Campanhas. */
export async function captureOpen(audience: "buyer" | "supplier"): Promise<boolean> {
  const { data, error } = await (await createClient()).rpc("public_setting", { p_key: "capture" });
  if (error) throw new Error(error.message);
  return (data as Record<string, boolean> | null)?.[audience] === true;
}
export const isBuyer = (session: Session | null) => session?.profile.kind === "customer" && session.customer?.status === "approved";

export const loadCart = cache(async (): Promise<Cart | null> => {
  const { data, error } = await (await createClient()).rpc("my_cart");
  if (error) throw new Error(error.message);
  return data as unknown as Cart | null;
});

/** "rule" é a regra de revenda do fornecedor; "blocked", o motivo de esta loja não poder comprar. */
export type Price = { value: number; list: number; promo: boolean; rule?: string; blocked?: string };
export async function loadRules(products: string[], customer?: string | null): Promise<Map<string, { rule: string; blocked: string | null }>> {
  if (!products.length) return new Map();
  const { data, error } = await (await createClient()).rpc("resale_rules", { p_products: products, ...(customer && { p_customer: customer }) });
  if (error) throw new Error(error.message);
  return new Map(data.map((r) => [r.product_id, { rule: r.rule, blocked: r.blocked as string | null }]));
}
/** Preço de cada produto para quem está olhando: o do lojista, o de tabela (equipe) ou o público, se a LIBARA o mostra. */
export async function loadPrices(session: Session | null, rows: { id: string | null; public_price: number | null }[]): Promise<Map<string, Price>> {
  const ids = rows.map((r) => r.id!);
  const prices = new Map<string, Price>();
  if (!ids.length) return prices;
  const supabase = await createClient();
  // Em partes: o banco devolve no máximo 1.000 linhas por vez.
  const parts = <T,>(size: number, load: (part: string[]) => Promise<T[]>) =>
    Promise.all(Array.from({ length: Math.ceil(ids.length / size) }, (_, i) => load(ids.slice(i * size, (i + 1) * size)))).then((r) => r.flat());
  if (isBuyer(session)) {
    const [quotes, rules] = await Promise.all([parts(500, async (part) => {
      const { data, error } = await supabase.rpc("my_prices", { p_products: part });
      if (error) throw new Error(error.message);
      return data as unknown as { product_id: string; unit_price: number; list_price: number; is_promotion: boolean }[];
    }), parts(500, async (part) => [...await loadRules(part)]).then((r) => new Map(r))]);
    for (const q of quotes) if (q.unit_price > 0) prices.set(q.product_id, { value: q.unit_price, list: q.list_price, promo: q.is_promotion, rule: rules.get(q.product_id)?.rule, blocked: rules.get(q.product_id)?.blocked ?? undefined });
  } else if (session && can(session, "products.read")) {
    const list = await parts(100, async (part) => {
      const { data, error } = await supabase.from("products").select("id, base_price").in("id", part);
      if (error) throw new Error(error.message);
      return data;
    });
    for (const p of list) if (p.base_price > 0) prices.set(p.id, { value: p.base_price, list: p.base_price, promo: false });
  } else {
    for (const r of rows) if (r.public_price) prices.set(r.id!, { value: r.public_price, list: r.public_price, promo: false });
  }
  return prices;
}
/** O que dizer no lugar do preço quando ele não aparece. */
export const priceNote = (session: Session | null) =>
  !session ? "Entre para ver o preço" : session.profile.kind === "customer" && !isBuyer(session) ? "Preço após a aprovação" : "Sob consulta";

export async function companyInfo(): Promise<Record<string, string | undefined>> {
  const { data } = await (await createClient()).from("settings").select("value").eq("key", "company").maybeSingle();
  return (data?.value ?? {}) as Record<string, string | undefined>;
}

/** Respostas da LIBARA esperando o lojista fechar. */
export const answeredOffers = cache(async (session: Session | null): Promise<number> => {
  if (!isBuyer(session)) return 0;
  const { count, error } = await (await createClient()).from("lot_offers").select("id", { count: "exact", head: true }).eq("status", "answered").gt("expires_at", new Date().toISOString());
  if (error) throw new Error(error.message);
  return count ?? 0;
});

/** Produtos marcados com o coração pela empresa de quem está olhando. */
export const loadFavorites = cache(async (session: Session | null): Promise<Set<string>> => {
  if (!isBuyer(session)) return new Set();
  const { data, error } = await (await createClient()).from("favorites").select("product_id").order("created_at", { ascending: false }).limit(500);
  if (error) throw new Error(error.message);
  return new Set(data.map((f) => f.product_id));
});
/** O que a empresa já comprou, do pedido mais novo para o mais antigo. */
export async function loadBought(session: Session | null): Promise<string[]> {
  if (!isBuyer(session)) return [];
  const { data, error } = await (await createClient()).from("orders").select("order_items(product_id)").neq("status", "cancelled").order("created_at", { ascending: false }).limit(20);
  if (error) throw new Error(error.message);
  return recentIds(data);
}
