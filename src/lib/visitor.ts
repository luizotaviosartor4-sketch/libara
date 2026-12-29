import "server-only";
import { createHash } from "node:crypto";
import { headers } from "next/headers";
import { todayBR } from "@/lib/proposals";

/** Marca do visitante para o limite de envios: o endereço de internet não é guardado, e a marca muda todo dia e sai do banco em 2 dias. */
export async function visitorKey(): Promise<string> {
  const h = await headers();
  const ip = h.get("x-real-ip") ?? h.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "";
  return createHash("sha256").update(`${todayBR()}|${process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? ""}|${ip}|${h.get("user-agent") ?? ""}`).digest("hex");
}
