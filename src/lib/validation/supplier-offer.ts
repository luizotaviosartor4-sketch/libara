import { z } from "zod";
import { CONDITIONS } from "@/lib/lots";
import { parseQty, UNITS } from "@/lib/products";
import { todayBR } from "@/lib/proposals";
import { optionalId, optionalText } from "./admin";
import { money } from "./leads";

/** Mercadoria oferecida pelo fornecedor dentro da área dele. O banco confere tudo de novo. */
export const supplierOfferSchema = z.object({
  title: z.string().trim().min(2, "Diga o que é a mercadoria").max(200, "Máximo de 200 caracteres"),
  description: optionalText(4000), category_id: optionalId,
  quantity: z.string().transform((v, ctx) => {
    const n = parseQty(v);
    if (n === null) { ctx.addIssue({ code: "custom", message: "Informe a quantidade" }); return z.NEVER; }
    if (Number.isNaN(n) || n <= 0 || n > 99_999_999) { ctx.addIssue({ code: "custom", message: "Quantidade inválida. Exemplo: 500" }); return z.NEVER; }
    return n;
  }),
  unit: z.enum(UNITS.map(([u]) => u) as [string, ...string[]], "Escolha a unidade"),
  asking_price: money.refine((v) => v !== null && v > 0, "Informe quanto quer receber"),
  condition: z.enum(Object.keys(CONDITIONS) as [string, ...string[]], "Escolha a condição"),
  available_until: z.union([z.literal(""), z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Data inválida").refine((v) => !Number.isNaN(Date.parse(v)), "Data inválida").refine((v) => v >= todayBR(), "Use uma data de hoje em diante")]).transform((v) => v || null),
  resale_note: optionalText(300),
  authorized: z.string().optional().refine((v) => v === "on", "Marque para enviar").transform(() => true),
});
