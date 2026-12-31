import "server-only";
import { whatsappUrl } from "./crm/leads";
import { companyInfo } from "./store-data";
import { createClient } from "./supabase/server";

/** Links das fotos, que ficam em pasta fechada. Valem uma hora. */
export async function photoLinks(paths: (string | null)[]): Promise<Map<string, string>> {
  const list = paths.filter((p): p is string => Boolean(p));
  if (!list.length) return new Map();
  const { data } = await (await createClient()).storage.from("lots").createSignedUrls(list, 3600);
  return new Map((data ?? []).flatMap((d) => (d.path && d.signedUrl ? [[d.path, d.signedUrl] as const] : [])));
}

/** WhatsApp da LIBARA com a mensagem começada. Nulo enquanto o número não está em Configurações. */
export async function talkUrl(message: string): Promise<string | null> {
  const url = whatsappUrl((await companyInfo()).whatsapp ?? null);
  return url && `${url}?text=${encodeURIComponent(message)}`;
}
