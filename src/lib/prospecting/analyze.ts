/**
 * Análise e classificação de lojas encontradas no Google Maps (sem rede nem banco: testável).
 * Regra da casa: cada oportunidade sai de um fato conferido. Sem fato, não há serviço recomendado.
 */
import type { LeadRating } from "@/lib/crm/leads";

export const CATEGORIES = [
  "Lojas de roupas", "Lojas de calçados", "Lojas de informática", "Lojas de móveis",
  "Lojas de materiais de construção", "Lojas de variedades",
] as const;
export const CITIES = [
  "Criciúma", "Içara", "Forquilhinha", "Nova Veneza", "Morro da Fumaça", "Cocal do Sul", "Siderópolis", "Urussanga", "Balneário Rincão", "Araranguá",
] as const;

export type Place = {
  id: string; name: string; segment: string; city: string; address: string;
  phone: string | null; website: string | null; mapsUrl: string;
  status: "open" | "closed" | "unknown"; reviews: number;
};

/** O que a página inicial mostrou. "failed": o endereço existe, mas não abriu na conferência. */
export type SiteCheck =
  | { kind: "none" }
  | { kind: "social"; url: string }
  | { kind: "failed"; url: string }
  | { kind: "page"; url: string; https: boolean; mobile: boolean; year: number | null; whatsapp: boolean; form: boolean; instagram: string | null };

export type Prospect = {
  place: Place; site: SiteCheck; instagram: string | null;
  opportunity: string | null; service: string | null; why: string;
  rating: LeadRating; ratingWhy: string; message: string | null;
  sources: { label: string; url: string }[];
};

const SOCIAL = /(^|\.)(instagram\.com|facebook\.com|fb\.com|linktr\.ee|wa\.me|whatsapp\.com|linktree\.com|bio\.link|beacons\.ai)$/i;
export const isSocial = (url: string) => { try { return SOCIAL.test(new URL(url).hostname); } catch { return false; } };

/** Perfil do Instagram a partir de um link. Publicações, vídeos e o próprio site do Instagram não contam. */
export function instagramProfile(url: string): string | null {
  const m = /instagram\.com\/([a-z0-9._]{2,30})(?=[/?#"'\s]|$)/i.exec(url);
  return m && !/^(p|reel|reels|explore|stories|accounts|tv|share|about|developer)$/i.test(m[1]!) ? `https://www.instagram.com/${m[1]!.toLowerCase()}/` : null;
}

/** Lê os sinais da página inicial. O ano é o maior citado junto ao aviso de direitos autorais. */
export function readPage(html: string, url: string): Extract<SiteCheck, { kind: "page" }> {
  const text = html.replace(/<(script|style)[\s\S]*?<\/\1>/gi, " ").replace(/<[^>]+>/g, " ").replace(/&copy;|&#169;/gi, "©");
  const years = [...text.matchAll(/(?:©|copyright|direitos reservados)[^©]{0,60}/gi)].flatMap((m) => [...m[0].matchAll(/\b(20\d{2})\b/g)].map((y) => Number(y[1])));
  const instagram = [...html.matchAll(/https?:\/\/(?:www\.)?instagram\.com\/[^"'\s<>]+/gi)].map((m) => instagramProfile(m[0])).find(Boolean) ?? null;
  return {
    kind: "page", url, instagram,
    https: url.startsWith("https:"),
    mobile: /<meta[^>]+name\s*=\s*["']?viewport/i.test(html),
    year: years.length ? Math.max(...years) : null,
    whatsapp: /wa\.me\/|api\.whatsapp\.com|web\.whatsapp\.com|whatsapp:\/\//i.test(html),
    form: /<form[\s\S]*?<(textarea|input[^>]+type\s*=\s*["']?email)/i.test(html),
  };
}

/** Redes nacionais ou regionais grandes: fora do porte que procuramos. */
const CHAINS = /\b(havan|magazine luiza|magalu|casas bahia|ponto frio|lojas? renner|c&a|riachuelo|marisa|pernambucanas|quero[- ]quero|koerich|leroy merlin|cassol|americanas|lojas colombo|centauro|decathlon|berlanda|lojas becker)\b/i;
export const MIN_REVIEWS = 20;
const OLD_YEARS = 3;

function opportunityOf(site: SiteCheck, year: number): { opportunity: string; service: string; why: string; ask: string } | null {
  if (site.kind === "none") return {
    opportunity: "Não tem site informado no Google Maps", service: "Criação de site profissional",
    why: "Quem acha a loja no Google não encontra um site com produtos, horários e contato.",
    ask: "vi que o perfil da loja no Google não tem um site",
  };
  if (site.kind === "social") return {
    opportunity: "O link do Google Maps leva a uma rede social, não a um site próprio", service: "Landing page",
    why: "A loja já divulga na internet, mas depende de uma página que não é dela para apresentar produtos e receber contatos.",
    ask: "vi que o link da loja no Google leva para uma rede social, e não para uma página própria",
  };
  if (site.kind !== "page") return null;
  const flaws = [
    !site.mobile && "não está adaptado para celular",
    !site.https && "abre sem conexão segura (https)",
    site.year !== null && year - site.year >= OLD_YEARS && `mostra ${site.year} no rodapé`,
  ].filter((f): f is string => Boolean(f));
  if (flaws.length) return {
    opportunity: `O site ${flaws.join(", ")}`, service: "Criação de site profissional (reformulação)",
    why: "São sinais de site desatualizado, conferidos na página inicial.",
    ask: `entrei no site da loja e notei que ele ${flaws[0]}`,
  };
  if (!site.whatsapp && !site.form) return {
    opportunity: "A página inicial do site não tem WhatsApp nem formulário de contato", service: "Automação de atendimento",
    why: "Quem visita o site não encontra na primeira página um jeito direto de falar com a loja.",
    ask: "entrei no site da loja e não achei na página inicial um botão para falar com vocês",
  };
  return null;
}

export function analyze(place: Place, site: SiteCheck, now = new Date()): Prospect {
  const instagram = site.kind === "page" ? site.instagram : site.kind === "social" ? instagramProfile(site.url) : null;
  const sources = [{ label: "Google Maps", url: place.mapsUrl }, ...("url" in site ? [{ label: site.kind === "social" ? "Rede social" : "Site da loja", url: site.url }] : [])];
  const base = { place, site, instagram, sources };
  const none = { opportunity: null, service: null, message: null };

  if (place.status === "closed") return { ...base, ...none, why: "Loja fechada não é cliente possível.", rating: "C", ratingWhy: "O Google Maps informa que a loja está fechada." };
  if (CHAINS.test(place.name)) return { ...base, ...none, why: "Procuramos pequenas e médias empresas.", rating: "C", ratingWhy: "É uma rede grande, fora do perfil de cliente." };

  const found = opportunityOf(site, now.getFullYear());
  if (!found) {
    return site.kind === "failed"
      ? { ...base, ...none, why: "O site não abriu na conferência. Abra pelo link antes de concluir algo.", rating: "B", ratingWhy: "Falta conferir o site para saber se há oportunidade." }
      : { ...base, ...none, why: "O site atende aos pontos conferidos. Não há necessidade identificada.", rating: "C", ratingWhy: "Nenhuma oportunidade encontrada nos dados públicos." };
  }
  const { ask, ...rest } = found;
  const gaps = [
    place.status !== "open" && "o Google Maps não informa se está em funcionamento",
    !place.phone && "não há telefone público",
    place.reviews < MIN_REVIEWS && `tem poucas avaliações no Google (${place.reviews})`,
  ].filter((g): g is string => Boolean(g));
  return {
    ...base, ...rest,
    rating: gaps.length ? "B" : "A",
    ratingWhy: gaps.length ? `Tem oportunidade, mas ${gaps.join(" e ")}.` : `Em funcionamento, com telefone, ${place.reviews} avaliações no Google e oportunidade identificada.`,
    message: `Olá! Tudo bem? Encontrei a ${place.name} no Google Maps e ${ask}. Trabalho com soluções digitais para o comércio de ${place.city} e região e tenho uma ideia simples para isso. Quem cuida dessa parte na loja? Se fizer sentido, mostro um exemplo, sem compromisso.`,
  };
}

const ORDER = { A: 0, B: 1, C: 2 } as const;
export const byPotential = (a: Prospect, b: Prospect) => ORDER[a.rating] - ORDER[b.rating] || b.place.reviews - a.place.reviews;

/** Anotação do lead: a pessoa que for abordar vê o motivo, as fontes e a mensagem para revisar. */
export function leadNotes(p: Prospect): string {
  return [
    p.opportunity && `Oportunidade: ${p.opportunity}.`, p.service && `Serviço: ${p.service}.`, `Justificativa: ${p.why}`,
    `Classe ${p.rating}: ${p.ratingWhy}`, "Responsável pela decisão: não identificado, perguntar no primeiro contato.",
    `Endereço: ${p.place.address}`, p.place.website && `Site: ${p.place.website}`, p.instagram && `Instagram: ${p.instagram}`,
    p.message && `Mensagem para revisar: ${p.message}`, `Fontes: ${p.sources.map((s) => s.url).join(" ")}`,
  ].filter(Boolean).join("\n").slice(0, 2000);
}
