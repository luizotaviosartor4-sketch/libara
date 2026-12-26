"use server";

import { z } from "zod";
import { requireStaff } from "@/lib/auth/session";
import { analyze, byPotential, type Prospect } from "@/lib/prospecting/analyze";
import { isPlacesConfigured, PlacesError, searchPlaces } from "@/lib/prospecting/places";
import { checkSite } from "@/lib/prospecting/site";

export type ProspectResult = { error?: string; list?: Prospect[] };
const text = z.string().trim().min(3).max(60);
const inputSchema = z.object({ category: text, city: text });

/** Pesquisa e analisa. Não grava nada e não fala com ninguém: quem aprova e aborda é a pessoa. */
export async function prospectAction(input: { category: string; city: string }): Promise<ProspectResult> {
  await requireStaff("crm.write");
  const parsed = inputSchema.safeParse(input);
  if (!parsed.success) return { error: "Informe o tipo de loja e a cidade." };
  if (!isPlacesConfigured()) return { error: "Falta ligar o Google Maps." };
  try {
    const places = await searchPlaces(parsed.data.category, parsed.data.city);
    const list = await Promise.all(places.map(async (p) => analyze(p, p.status === "closed" ? { kind: "none" } : await checkSite(p.website))));
    return { list: list.sort(byPotential) };
  } catch (e) {
    if (e instanceof PlacesError) return { error: e.message };
    console.error("[prospecção]", e instanceof Error ? e.message : e);
    return { error: "Não foi possível pesquisar agora. Tente de novo." };
  }
}
