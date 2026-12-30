import { z } from "zod";
import { CAMPAIGN_CHANNELS, CONTACT_KINDS, IDLE_TIMES, LEGAL_BASES, MOVABLE_STAGES, PRIVACY_KINDS, readTags } from "@/lib/acquisition";
import { CONDITIONS, EVIDENCE } from "@/lib/lots";
import { parseQty, UNITS } from "@/lib/products";
import { CHANNELS } from "@/lib/match/match";
import { todayBR } from "@/lib/proposals";
import { optionalId, optionalPhone, optionalText } from "./admin";
import { isValidCNPJ, normalizeDocument } from "./documents";
import { leadSchema, money, newLeadSchema } from "./leads";
import { UF } from "./uf";

const keys = <T extends object>(o: T) => Object.keys(o) as [string, ...string[]];
const choice = (o: object, message = "Opção inválida") => z.union([z.literal(""), z.enum(keys(o))], message).transform((v) => v || null);
const day = z.union([z.literal(""), z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Data inválida").refine((v) => !Number.isNaN(Date.parse(v)), "Data inválida")]).transform((v) => v || null);
const qty = z.string().transform((v, ctx) => {
  const n = v.trim() ? parseQty(v) : null;
  if (n !== null && (Number.isNaN(n) || n <= 0 || n > 99_999_999)) { ctx.addIssue({ code: "custom", message: "Quantidade inválida. Exemplo: 500" }); return z.NEVER; }
  return n;
});
const positive = money.refine((v) => v === null || v > 0, "Informe um valor maior que zero");

/** De onde vieram os dados do contato (LGPD). Vale para lojistas e fornecedores. */
export const originShape = {
  tags: z.string().max(600, "Use menos etiquetas").transform(readTags).refine((t) => t.length <= 15 && t.every((x) => x.length <= 40), "Até 15 etiquetas, de até 40 letras cada"),
  legal_basis: choice(LEGAL_BASES), contact_kind: choice(CONTACT_KINDS),
  obtained_on: day.refine((v) => v === null || (v >= "2000-01-01" && v <= todayBR()), "A data não pode estar no futuro"),
};
export const originSchema = z.object(originShape);
/** Lead completo, como nas telas de cadastro e na planilha. */
export const fullLeadSchema = leadSchema.extend(originShape);
export const newFullLeadSchema = newLeadSchema.extend(originShape);

const base = newLeadSchema.pick({ document: true, contact_name: true, phone: true, whatsapp: true, email: true, city: true, state: true, source: true, owner_id: true, notes: true, next_contact_at: true });
const supplierObject = base.extend({
  company_name: z.string().trim().min(2, "Informe o nome da empresa").max(160, "Máximo de 160 caracteres"),
  products: optionalText(500), category_id: optionalId, quantity: qty, unit: z.enum(UNITS.map(([u]) => u) as [string, ...string[]], "Escolha a unidade"), asked_value: positive,
  condition: choice(CONDITIONS), idle_time: choice(IDLE_TIMES), resale_note: optionalText(300).default(null), evidence: z.enum(keys(EVIDENCE), "Escolha a situação do estoque"), evidence_note: optionalText(500), ...originShape,
});
const proven = (v: { evidence: string; evidence_note: string | null }) => v.evidence !== "confirmed" || Boolean(v.evidence_note);
const PROOF = { path: ["evidence_note"], message: "Diga como o estoque foi confirmado", when: () => true };
export const newSupplierLeadSchema = supplierObject.refine(proven, PROOF);
/** Na edição, o próximo contato vem do registro de contatos. */
export const supplierLeadSchema = supplierObject.omit({ next_contact_at: true }).refine(proven, PROOF);
/** Linha de planilha: só o contato e o que a empresa tem. */
export const supplierRowSchema = supplierObject.pick({ company_name: true, document: true, contact_name: true, phone: true, whatsapp: true, email: true, city: true, state: true, products: true, source: true, owner_id: true, notes: true, tags: true, legal_basis: true, contact_kind: true, obtained_on: true });

export const supplierStageSchema = z.object({ id: z.string().uuid(), stage: z.enum(MOVABLE_STAGES, "Escolha a etapa"), lost_reason: optionalText(300) })
  .refine((v) => v.stage !== "lost" || v.lost_reason, { path: ["lost_reason"], message: "Informe o motivo", when: () => true });
export const supplierConvertSchema = z.object({
  id: z.string().uuid(), legal_name: z.string().trim().min(2, "Informe o nome da empresa").max(200, "Máximo de 200 caracteres"),
  document: z.string().transform(normalizeDocument).refine((v) => v === "" || isValidCNPJ(v), "CNPJ inválido"), lot: z.string().optional().transform((v) => v === "on"),
});

export const campaignSchema = z.object({
  name: z.string().trim().min(2, "Dê um nome à campanha").max(80, "Máximo de 80 caracteres"),
  audience: z.enum(["buyer", "supplier"], "Escolha o público"), channel: z.enum(keys(CAMPAIGN_CHANNELS), "Escolha o canal"),
  starts_on: day, ends_on: day, notes: optionalText(500),
}).refine((v) => !v.starts_on || !v.ends_on || v.starts_on <= v.ends_on, { path: ["ends_on"], message: "O fim precisa ser depois do início", when: () => true });

export const attributionSchema = z.object({
  model: z.enum(["first", "last"], "Escolha o critério"),
  window_days: z.string().trim().regex(/^\d{1,3}$/, "De 1 a 365 dias").transform(Number).refine((n) => n >= 1 && n <= 365, "De 1 a 365 dias"),
  supplier: z.string().optional().transform((v) => v === "on"), buyer: z.string().optional().transform((v) => v === "on"),
});

/** Formulários públicos. O banco confere tudo de novo. */
const phone = optionalPhone.transform((v) => v || null);
const contact = {
  company_name: z.string().trim().min(2, "Informe o nome da empresa").max(160, "Máximo de 160 caracteres"), contact_name: z.string().trim().min(2, "Informe seu nome").max(120, "Máximo de 120 caracteres"),
  phone, email: z.union([z.literal(""), z.string().trim().toLowerCase().max(200).email("E-mail inválido")]).transform((v) => v || null),
  document: z.string().transform(normalizeDocument).refine((v) => v === "" || isValidCNPJ(v), "CNPJ inválido. Confira os números"),
  city: optionalText(100), state: z.union([z.literal(""), z.enum(UF)], "Estado inválido").transform((v) => v || null), category_id: optionalId,
  consent: z.literal("on", "Marque para podermos falar com você"),
};
const reachable = <T extends { phone: string | null; email: string | null }>(v: T) => Boolean(v.phone || v.email);
const oneWay = { path: ["phone"], message: "Informe o WhatsApp ou o e-mail", when: () => true };
export const supplierFormSchema = z.object({ ...contact,
  products: z.string().trim().min(2, "Conte o que você tem em estoque").max(500, "Máximo de 500 caracteres"), quantity: qty, unit: z.enum(UNITS.map(([u]) => u) as [string, ...string[]], "Escolha a unidade"), asked_value: positive,
  condition: choice(CONDITIONS), idle_time: choice(IDLE_TIMES), resale_note: optionalText(300).default(null),
}).refine(reachable, oneWay);
export const buyerFormSchema = z.object({ ...contact, products: optionalText(500), budget: positive, channel: choice(CHANNELS), alerts: z.string().optional().transform((v) => v === "on") }).refine(reachable, oneWay);
export const privacyFormSchema = z.object({
  kind: z.enum(keys(PRIVACY_KINDS), "Escolha o pedido"), name: z.string().trim().max(120, "Máximo de 120 caracteres"),
  contact: z.string().trim().max(200).refine((v) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v) || [10, 11].includes(v.replace(/\D/g, "").length), "Informe o e-mail ou o telefone com DDD"),
  message: z.string().trim().max(1000, "Máximo de 1.000 caracteres"),
}).refine((v) => v.kind === "opt_out" || v.name.length >= 2, { path: ["name"], message: "Informe seu nome", when: () => true });

export const retentionSchema = z.object({ retention_months: z.string().trim().regex(/^\d{1,3}$/, "De 6 a 120 meses").transform(Number).refine((n) => n >= 6 && n <= 120, "De 6 a 120 meses") });
export const reasonSchema = z.string().trim().min(5, "Escreva o motivo").max(300, "Máximo de 300 caracteres");
