import { z } from "zod";
import { parseQty } from "../products";
import { OUT_REASONS } from "../stock";
import { optionalId, optionalText } from "./admin";
import { money } from "./leads";

/** Zero só vale na contagem ("não tem nenhum na prateleira"). */
const amount = (zero: boolean) => z.string().transform((v, ctx) => {
  const n = parseQty(v);
  if (n === null || Number.isNaN(n) || n > 99_999_999 || (!zero && n === 0)) {
    ctx.addIssue({ code: "custom", message: n === null ? "Informe a quantidade" : "Quantidade inválida. Exemplo: 10" });
    return z.NEVER;
  }
  return n;
});

const base = { note: optionalText(500), request: z.string().uuid("Recarregue a página e tente de novo") };
export const stockSchema = z.discriminatedUnion("kind", [
  z.object({ ...base, kind: z.literal("purchase"), quantity: amount(false), unit_cost: money.refine((v) => v !== null, "Informe quanto custou cada um"), supplier_id: optionalId }),
  z.object({ ...base, kind: z.literal("return"), quantity: amount(false) }),
  z.object({ ...base, kind: z.literal("other_in"), quantity: amount(false) }),
  z.object({ ...base, kind: z.literal("out"), quantity: amount(false), reason: z.enum(OUT_REASONS.map(([k]) => k) as [string, ...string[]], "Escolha o motivo") }),
  z.object({ ...base, kind: z.literal("count"), quantity: amount(true) }),
], "Escolha o tipo de lançamento");

export const reservationSchema = z.object({
  quantity: amount(false),
  customer_id: optionalId.optional(),
  note: optionalText(300),
  until: z.string().transform((v, ctx) => {
    if (!v) return null;
    const today = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date());
    if (!/^\d{4}-\d{2}-\d{2}$/.test(v) || Number.isNaN(Date.parse(v)) || v < today) {
      ctx.addIssue({ code: "custom", message: "Escolha hoje ou uma data futura" });
      return z.NEVER;
    }
    return v;
  }),
}).refine((v) => v.customer_id || v.note, { path: ["note"], message: "Diga para quem é a reserva" });
