import { z } from "zod";
import { ACTIVITY_TYPES, LEAD_RATINGS, localDateTimeToISO, parseMoney } from "@/lib/crm/leads";
import { optionalId, optionalPhone, optionalText } from "./admin";
import { isValidCNPJ, isValidCPF, normalizeDocument } from "./documents";
import { UF } from "./uf";

const blankToNull = <T extends string>(v: T | "") => v || null;

/** Data e hora opcionais, sempre no futuro. */
export const futureDateTime = z.string().transform((v, ctx) => {
  if (!v) return null;
  const iso = localDateTimeToISO(v);
  if (!iso || new Date(iso) <= new Date()) {
    ctx.addIssue({ code: "custom", message: iso ? "Escolha uma data no futuro" : "Data inválida" });
    return z.NEVER;
  }
  return iso;
});

/** Valor em reais, opcional. */
export const money = z.string().transform((v, ctx) => {
  const n = parseMoney(v);
  if (n !== null && (Number.isNaN(n) || n > 999_999_999)) {
    ctx.addIssue({ code: "custom", message: "Valor inválido. Exemplo: 5.000,00" });
    return z.NEVER;
  }
  return n;
});

export const leadSchema = z.object({
  company_name: z.string().trim().min(2, "Informe o nome da loja").max(160, "Máximo de 160 caracteres"),
  document: z.string().transform((v, ctx) => {
    const doc = normalizeDocument(v);
    if (!doc) return null;
    if (isValidCNPJ(doc) || isValidCPF(doc)) return doc;
    ctx.addIssue({ code: "custom", message: "CNPJ inválido. Confira os números" });
    return z.NEVER;
  }),
  contact_name: optionalText(120),
  phone: optionalPhone.transform(blankToNull),
  whatsapp: optionalPhone.transform(blankToNull),
  email: z.union([z.literal(""), z.string().trim().toLowerCase().email("E-mail inválido")]).transform(blankToNull),
  city: optionalText(100),
  state: z.union([z.literal(""), z.enum(UF)], "Estado inválido. Use a sigla, como SP").transform(blankToNull),
  segment_id: optionalId,
  products_sold: optionalText(500),
  purchase_potential: money,
  rating: z.union([z.literal(""), z.enum(LEAD_RATINGS)], "Use A, B ou C").transform(blankToNull),
  source: optionalText(80),
  owner_id: optionalId,
  notes: optionalText(2000),
});

export const newLeadSchema = leadSchema.extend({ next_contact_at: futureDateTime });

export const activitySchema = z.object({
  type: z.enum(ACTIVITY_TYPES, "Escolha o tipo"),
  description: z.string().trim().min(2, "Descreva o contato").max(2000, "Máximo de 2.000 caracteres"),
  next_action_at: futureDateTime,
});

export const stageSchema = z.object({
  opportunity_id: z.string().uuid(),
  stage_id: z.string().uuid("Escolha a etapa"),
  lost_reason: optionalText(300),
});

const handoffNote = (missing: string) => z.string().trim().min(5, missing).max(1000, "Máximo de 1.000 caracteres");
export const passSchema = z.object({ opportunity_id: z.string().uuid(), closer_id: z.string("Escolha o closer").uuid("Escolha o closer"), note: handoffNote("Escreva um resumo para o closer") });
export const returnSchema = z.object({ opportunity_id: z.string().uuid(), note: handoffNote("Escreva o motivo da devolução") });

export const convertSchema = z.object({
  customer_type: z.enum(["retailer", "reseller", "company"], "Escolha o perfil"),
  person_type: z.enum(["PJ", "PF"], "Escolha o tipo de pessoa"),
  document: z.string().transform(normalizeDocument),
  legal_name: z.string().trim().min(3, "Informe a razão social / nome completo").max(200, "Máximo de 200 caracteres"),
  trade_name: z.string().trim().max(200, "Máximo de 200 caracteres"),
  contact_name: z.string().trim().min(3, "Informe o nome do responsável").max(120, "Máximo de 120 caracteres"),
  email: z.string().trim().toLowerCase().email("E-mail inválido"),
  phone: optionalPhone.refine((v) => v !== "", "Informe o telefone"),
  state_registration: z.string().trim().max(30, "Máximo de 30 caracteres"),
});

/** O documento é conferido mesmo quando outros campos têm erro (o Zod pularia essa checagem). */
export function documentError(values: Record<string, string>): string | null {
  const doc = normalizeDocument(values.document ?? "");
  const pj = values.person_type !== "PF";
  return (pj ? isValidCNPJ(doc) : isValidCPF(doc)) ? null : pj ? "CNPJ inválido" : "CPF inválido";
}

/** Dados que a equipe edita na ficha. Documento e situação não mudam por aqui. */
export const customerSchema = convertSchema.omit({ person_type: true, document: true }).extend({
  trade_name: optionalText(200),
  state_registration: optionalText(30),
  website: optionalText(200),
  monthly_volume_estimate: money,
  segment_id: optionalId,
  assigned_seller_id: optionalId,
});

export const dealSchema = z.object({
  customer_id: z.string().uuid(),
  title: z.string().trim().min(2, "Descreva a negociação").max(160, "Máximo de 160 caracteres"),
  estimated_value: money,
  stage_id: z.string().uuid("Escolha a etapa"),
});
