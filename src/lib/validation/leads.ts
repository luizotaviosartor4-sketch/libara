import { z } from "zod";
import { ACTIVITY_TYPES, LEAD_RATINGS, localDateTimeToISO, parseMoney } from "@/lib/crm/leads";
import { optionalId, optionalPhone, optionalText } from "./admin";
import { UF } from "./schemas";

const blankToNull = <T extends string>(v: T | "") => v || null;

/** Data e hora opcionais, sempre no futuro. */
const futureDateTime = z.string().transform((v, ctx) => {
  if (!v) return null;
  const iso = localDateTimeToISO(v);
  if (!iso || new Date(iso) <= new Date()) {
    ctx.addIssue({ code: "custom", message: iso ? "Escolha uma data no futuro" : "Data inválida" });
    return z.NEVER;
  }
  return iso;
});

export const leadSchema = z.object({
  company_name: z.string().trim().min(2, "Informe o nome da loja").max(160, "Máximo de 160 caracteres"),
  contact_name: optionalText(120),
  phone: optionalPhone.transform(blankToNull),
  whatsapp: optionalPhone.transform(blankToNull),
  email: z.union([z.literal(""), z.string().trim().toLowerCase().email("E-mail inválido")]).transform(blankToNull),
  city: optionalText(100),
  state: z.union([z.literal(""), z.enum(UF, "Estado inválido")]).transform(blankToNull),
  segment_id: optionalId,
  products_sold: optionalText(500),
  purchase_potential: z.string().transform((v, ctx) => {
    const n = parseMoney(v);
    if (n !== null && (Number.isNaN(n) || n > 999_999_999)) {
      ctx.addIssue({ code: "custom", message: "Valor inválido. Exemplo: 5.000,00" });
      return z.NEVER;
    }
    return n;
  }),
  rating: z.union([z.literal(""), z.enum(LEAD_RATINGS, "Classificação inválida")]).transform(blankToNull),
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
