import "server-only";
import type { SideTab } from "@/components/ui/side";
import type { Audience } from "@/lib/acquisition";
import type { createClient } from "@/lib/supabase/server";
import type { Suspect } from "./side-switch";

type Db = Awaited<ReturnType<typeof createClient>>;

/** As duas listas lado a lado, com quantos estão em aberto em cada uma. */
export async function sideTabs(db: Db, on: Audience): Promise<SideTab[]> {
  const [buyers, suppliers] = await Promise.all([
    db.from("leads").select("id", { count: "exact", head: true }).eq("status", "open"),
    db.from("supplier_leads").select("id", { count: "exact", head: true }).not("stage", "in", "(won,lost)"),
  ]);
  const failed = buyers.error ?? suppliers.error;
  if (failed) throw new Error(failed.message);
  return [
    { key: "buyer", label: "Lojistas", side: "buyer", href: "/admin/aquisicao", on: on === "buyer", count: buyers.count! },
    { key: "supplier", label: "Fornecedores", side: "supplier", href: "/admin/captacao", on: on === "supplier", count: suppliers.count! },
  ];
}

export async function sideSuspects(db: Db, side: Audience): Promise<Suspect[]> {
  const { data, error } = await db.rpc("side_suspects", { p_side: side }).limit(50);
  if (error) throw new Error(error.message);
  return data.map((s) => ({ id: s.id, name: s.name, place: [s.city, s.state].filter(Boolean).join(" / "), twin: s.other_name }));
}
