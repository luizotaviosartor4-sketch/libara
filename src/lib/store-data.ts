import "server-only";
import { cache } from "react";
import { can, type Session } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import type { Cart } from "./store";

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

export type Price = { value: number; list: number; promo: boolean };
/** Preço de cada produto para quem está olhando: o do lojista, o de tabela (equipe) ou o público, se a LIBARA o mostra. */
export async function loadPrices(session: Session | null, rows: { id: string | null; public_price: number | null }[]): Promise<Map<string, Price>> {
  const ids = rows.map((r) => r.id!);
  const prices = new Map<string, Price>();
  if (!ids.length) return prices;
  const supabase = await createClient();
  if (isBuyer(session)) {
    const { data, error } = await supabase.rpc("my_prices", { p_products: ids });
    if (error) throw new Error(error.message);
    for (const q of data as unknown as { product_id: string; unit_price: number; list_price: number; is_promotion: boolean }[]) {
      if (q.unit_price > 0) prices.set(q.product_id, { value: q.unit_price, list: q.list_price, promo: q.is_promotion });
    }
  } else if (session && can(session, "products.read")) {
    const { data, error } = await supabase.from("products").select("id, base_price").in("id", ids);
    if (error) throw new Error(error.message);
    for (const p of data) if (p.base_price > 0) prices.set(p.id, { value: p.base_price, list: p.base_price, promo: false });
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
