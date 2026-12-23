import { z } from "zod";
import { optionalPhone, optionalText } from "./admin";
import { isValidCNPJ, isValidCPF, normalizeDocument } from "./documents";
import { futureDateTime, money } from "./leads";
import { UF } from "./uf";

/** Site ou rede social: aceita "loja.com.br" e "@loja"; só guarda endereços http(s). */
export function siteUrl(value: string | null): string | null {
  const v = (value ?? "").trim();
  if (!v) return null;
  if (v.startsWith("@")) return /^@[\w.]+$/.test(v) ? `https://instagram.com/${v.slice(1)}` : null;
  if (/^[a-z][a-z\d+.-]*:/i.test(v) && !/^https?:\/\//i.test(v)) return null;
  try {
    const url = new URL(/^https?:\/\//i.test(v) ? v : `https://${v}`);
    return url.hostname.includes(".") && !url.username ? url.href : null;
  } catch {
    return null;
  }
}

const phone = optionalPhone.transform((v) => v || null);

export const supplierSchema = z.object({
  legal_name: z.string().trim().min(2, "Informe o nome da empresa").max(200, "Máximo de 200 caracteres"),
  trade_name: optionalText(200),
  document: z.string().transform((v) => normalizeDocument(v) || null)
    .refine((v) => v === null || isValidCNPJ(v) || isValidCPF(v), "CNPJ ou CPF inválido"),
  contact_name: optionalText(120),
  whatsapp: phone,
  phone,
  email: z.union([z.literal(""), z.string().trim().toLowerCase().email("E-mail inválido")]).transform((v) => v || null),
  website: optionalText(200).refine((v) => v === null || siteUrl(v) !== null, "Endereço inválido. Exemplo: loja.com.br ou @loja"),
  city: optionalText(100),
  state: z.union([z.literal(""), z.enum(UF)], "Estado inválido").transform((v) => v || null),
  products_available: optionalText(2000),
  lead_time_days: z.string().trim().refine((v) => /^\d{0,3}$/.test(v), "Use só números, até 999").transform((v) => (v ? Number(v) : null)),
  payment_terms: optionalText(200),
  commercial_conditions: optionalText(2000),
  notes: optionalText(2000),
});

export const NEGOTIATION_STATUSES = ["open", "agreed", "lost"] as const;
export type NegotiationStatus = (typeof NEGOTIATION_STATUSES)[number];
export const NEGOTIATION_LABEL: Record<NegotiationStatus, string> = { open: "Em andamento", agreed: "Acordo fechado", lost: "Sem acordo" };

export const negotiationSchema = z.object({
  subject: z.string().trim().min(2, "Descreva o que está em negociação").max(200, "Máximo de 200 caracteres"),
  status: z.enum(NEGOTIATION_STATUSES, "Escolha a situação"),
  terms: optionalText(2000),
  estimated_value: money,
  next_action_at: futureDateTime,
});

export const CRITERIA = [["quality", "Qualidade"], ["delivery", "Entrega"], ["price", "Preço"], ["service", "Atendimento"]] as const;
const grade = z.coerce.number("Dê uma nota").int().min(1, "Dê uma nota").max(5, "Dê uma nota");
export const evaluationSchema = z.object({ quality: grade, delivery: grade, price: grade, service: grade, comment: optionalText(1000) });
