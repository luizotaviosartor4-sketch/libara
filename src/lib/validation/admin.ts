import { z } from "zod";
import { isValidCNPJ, normalizeDocument } from "./documents";

export const optionalText = (max: number) =>
  z.string().trim().max(max, `Máximo de ${max} caracteres`).transform((v) => v || null);
export const optionalId = z.union([z.literal(""), z.string().uuid("Opção inválida")]).transform((v) => v || null);
export const optionalPhone = z.string().transform((v) => v.replace(/\D/g, ""))
  .refine((v) => v === "" || v.length === 10 || v.length === 11, "Telefone com DDD");

export const companySchema = z.object({
  name: z.string().trim().min(2, "Informe o nome").max(120),
  legal_name: z.string().trim().max(200),
  document: z.string().transform(normalizeDocument).refine((v) => v === "" || isValidCNPJ(v), "CNPJ inválido"),
  email: z.union([z.literal(""), z.string().trim().toLowerCase().email("E-mail inválido")]),
  phone: optionalPhone,
  whatsapp: optionalPhone,
  address: z.string().trim().max(300),
});

export const segmentSchema = z.object({
  name: z.string().trim().min(2, "Mínimo de 2 caracteres").max(80, "Máximo de 80 caracteres"),
  description: optionalText(300),
});

export const categorySchema = z.object({
  name: z.string().trim().min(2, "Mínimo de 2 caracteres").max(80, "Máximo de 80 caracteres"),
  parent_id: optionalId,
  segment_id: optionalId,
});

export const staffSchema = z.object({
  full_name: z.string().trim().min(3, "Informe o nome completo").max(120),
  phone: optionalPhone.transform((v) => v || null),
});
export const newStaffSchema = staffSchema.extend({
  email: z.string().trim().toLowerCase().email("E-mail inválido"),
});

const perDay = (max: number) => z.string().trim().regex(/^\d{1,4}$/, `De 1 a ${max}`).transform(Number).pipe(z.number().min(1, `De 1 a ${max}`).max(max, `De 1 a ${max}`));
/** Limites de perguntas à IA. Os mesmos tetos valem no banco (ai_status). */
export const aiSettingsSchema = z.object({ on: z.string().optional().transform((v) => v === "on"), person: perDay(500), company: perDay(5000) })
  .refine((v) => v.company >= v.person, { path: ["company"], message: "Precisa ser igual ou maior que o de cada pessoa" });
