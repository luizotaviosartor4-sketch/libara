import "server-only";
import { cache } from "react";
import type { SupplierLot } from "@/lib/supplier-area";
import { createClient } from "@/lib/supabase/server";

/** Lotes de quem entrou, uma vez por tela (a moldura e a lista usam os mesmos). */
export const myLots = cache(async (): Promise<SupplierLot[]> => {
  const { data, error } = await (await createClient()).rpc("supplier_lots");
  if (error) throw new Error(error.message);
  return data as unknown as SupplierLot[];
});
