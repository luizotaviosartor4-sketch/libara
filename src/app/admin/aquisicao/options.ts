import "server-only";
import type { Audience } from "@/lib/acquisition";
import { createClient } from "@/lib/supabase/server";

export type Option = { id: string; name: string };

/** Segmentos e pessoas ativas. "keep" mantém na lista a opção atual, mesmo se já desativada. */
export async function leadOptions(keep: { segment?: string | null; owner?: string | null } = {}) {
  const supabase = await createClient();
  const [segments, team] = await Promise.all([
    supabase.from("segments").select("id, name, active").order("name"),
    supabase.from("profiles").select("id, full_name, email, is_active").eq("kind", "staff").order("full_name"),
  ]);
  if (segments.error || team.error) throw new Error((segments.error ?? team.error)!.message);
  return {
    segments: segments.data.filter((s) => s.active || s.id === keep.segment)
      .map((s): Option => ({ id: s.id, name: String(s.name) })),
    team: team.data.filter((p) => p.is_active || p.id === keep.owner)
      .map((p): Option => ({ id: p.id, name: p.full_name || String(p.email) })),
  };
}

/** Campanhas ativas: o nome delas é a origem dos leads. */
export async function campaignSources(audience: Audience): Promise<string[]> {
  const { data, error } = await (await createClient()).from("campaigns").select("name").eq("audience", audience).eq("active", true).order("name");
  if (error) throw new Error(error.message);
  return data.map((c) => c.name);
}
