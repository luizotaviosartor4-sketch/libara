import { z } from "zod";
import { parseQty } from "../products";
import { todayBR } from "../proposals";
import { optionalText } from "./admin";
import { money } from "./leads";

export const proposalSchema = z.object({
  target: z.string().refine((v) => /^[oc]:[0-9a-f-]{36}$/i.test(v), "Escolha para quem é a proposta"),
  valid_until: z.string().refine((v) => /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v)), "Escolha até quando a proposta vale")
    .refine((v) => v >= todayBR(), "Escolha hoje ou uma data futura"),
  payment_terms: optionalText(200),
  delivery_terms: optionalText(200),
  conditions: optionalText(2000),
  shipping_amount: money,
  items: z.array(z.object({
    product_id: z.string().uuid(),
    quantity: z.string().transform((v, ctx) => {
      const n = parseQty(v);
      if (n === null || Number.isNaN(n) || n <= 0 || n > 99_999_999) {
        ctx.addIssue({ code: "custom", message: n === null ? "Informe a quantidade" : "Quantidade inválida" });
        return z.NEVER;
      }
      return n;
    }),
    /** null: vale o preço do cliente. */
    unit_price: z.union([z.null(), money.refine((v) => v !== null, "Informe o preço")]),
  })).min(1, "Coloque pelo menos um produto").max(200, "Máximo de 200 produtos por proposta"),
});
export type ProposalInput = z.input<typeof proposalSchema>;

const percent = (v: string) => (v.trim() ? Number(v.replace("%", "").replace(",", ".").trim()) : null);
export const proposalSettingsSchema = z.object({
  max_discount: z.string().transform(percent).refine((v) => v === null || (v >= 0 && v < 100), "Use um número de 0 a 99, ou deixe em branco"),
  valid_days: z.string().transform((v) => Number(v)).refine((v) => Number.isInteger(v) && v >= 1 && v <= 365, "Use de 1 a 365 dias"),
});
