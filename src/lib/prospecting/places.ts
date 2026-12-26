import "server-only";
import type { Place } from "./analyze";

/** Busca de lojas pela API oficial do Google Maps (Places API, nova). Nada é copiado das páginas do Google. */
export const isPlacesConfigured = () => Boolean(process.env.GOOGLE_MAPS_API_KEY);
export class PlacesError extends Error {}

const FIELDS = ["id", "displayName", "formattedAddress", "addressComponents", "nationalPhoneNumber", "websiteUri", "googleMapsUri", "businessStatus", "userRatingCount"];
type ApiPlace = {
  id: string; displayName?: { text?: string }; formattedAddress?: string; nationalPhoneNumber?: string; websiteUri?: string; googleMapsUri?: string;
  addressComponents?: { longText?: string; types?: string[] }[]; businessStatus?: string; userRatingCount?: number;
};

/** Uma consulta, até 20 lojas. */
export async function searchPlaces(category: string, city: string): Promise<Place[]> {
  const res = await fetch("https://places.googleapis.com/v1/places:searchText", {
    method: "POST", cache: "no-store", signal: AbortSignal.timeout(12_000),
    headers: { "content-type": "application/json", "x-goog-api-key": process.env.GOOGLE_MAPS_API_KEY!, "x-goog-fieldmask": FIELDS.map((f) => `places.${f}`).join(",") },
    body: JSON.stringify({ textQuery: `${category} em ${city}, SC`, languageCode: "pt-BR", regionCode: "BR", pageSize: 20 }),
  }).catch(() => { throw new PlacesError("O Google Maps não respondeu. Tente de novo em instantes."); });
  if (!res.ok) {
    console.error("[prospecção] places", res.status, (await res.text()).slice(0, 300));
    throw new PlacesError(res.status === 429 ? "O limite de buscas do Google foi atingido. Tente mais tarde."
      : res.status === 400 || res.status === 403 ? "O Google não aceitou a chave. Confira se a Places API (New) está ativa e com faturamento."
      : "O Google Maps está fora do ar agora. Tente de novo em instantes.");
  }
  const { places = [] } = (await res.json()) as { places?: ApiPlace[] };
  return places.flatMap((p) => {
    if (!p.displayName?.text || !p.googleMapsUri) return [];
    const town = p.addressComponents?.find((c) => c.types?.includes("administrative_area_level_2"))?.longText;
    return [{
      id: p.id, name: p.displayName.text, segment: category, city: town ?? city, address: p.formattedAddress ?? "Não informado",
      phone: p.nationalPhoneNumber ?? null, website: p.websiteUri ?? null, mapsUrl: p.googleMapsUri, reviews: p.userRatingCount ?? 0,
      status: p.businessStatus === "OPERATIONAL" ? "open" as const : p.businessStatus?.startsWith("CLOSED") ? "closed" as const : "unknown" as const,
    }];
  });
}
