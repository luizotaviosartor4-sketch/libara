import { plain } from "./crm/import";
import { UF } from "./validation/uf";

/** Regra de revenda do lote. O texto para o lojista e a conferência no pedido saem do banco (resale_text, resale_block). */
export type ResalePlaces = { blocked_states: string[]; blocked_cities: string[] };

/** "Caxias do Sul/RS, Joinville - SC" vira ["Caxias do Sul/RS", "Joinville/SC"]. Cidade sem estado vem em "bad". */
export function readCities(text: string): { cities: string[]; bad: string[] } {
  const cities = new Map<string, string>(), bad: string[] = [];
  for (const part of text.split(/[,;\n]/).map((p) => p.trim()).filter(Boolean)) {
    const m = /^(.{2,100}?)\s*[/(-]\s*([a-z]{2})\)?$/i.exec(part), uf = m?.[2]!.toUpperCase();
    if (!m || !(UF as readonly string[]).includes(uf!) || /[/|]/.test(m[1]!)) bad.push(part);
    else if (!cities.has(plain(`${m[1]}/${uf}`))) cities.set(plain(`${m[1]}/${uf}`), `${m[1]!.replace(/\s+/g, " ")}/${uf}`);
  }
  return { cities: [...cities.values()], bad };
}

/** O lugar é proibido? Sem acento e sem diferença de maiúsculas, como no banco. */
export const placeBlocked = (r: ResalePlaces, city: string | null, state: string | null): boolean =>
  Boolean(state) && (r.blocked_states.includes(state!) || r.blocked_cities.some((c) => plain(c) === plain(`${city ?? ""}/${state}`)));

/** As regras diferentes que o lojista precisa aceitar, na ordem do carrinho. */
export const rulesOf = (items: { resale_rule: string | null }[]): string[] => [...new Set(items.flatMap((i) => i.resale_rule ?? []))];
