import { z } from "zod";
import { parseQty } from "../products";
import { optionalText } from "./admin";
import { money } from "./leads";

const whole = (min: number, max: number) => z.string().trim().transform((v, ctx) => {
  const n = Number(v);
  if (!/^\d+$/.test(v) || n < min || n > max) { ctx.addIssue({ code: "custom", message: `Use um número inteiro de ${min} a ${max}` }); return z.NEVER; }
  return n;
});
/** Vazio = não definido: o indicador avisa, em vez de presumir zero. */
const percent = z.string().transform((v, ctx) => {
  const n = parseQty(v.replace("%", ""));
  if (n !== null && !(n >= 0 && n <= 90)) { ctx.addIssue({ code: "custom", message: "Use um número de 0 a 90" }); return z.NEVER; }
  return n;
});
export const kpiTargetsSchema = z.object({ contact_hours: whole(1, 720), stale_days: whole(7, 365), min_margin_pct: percent, commission_pct: percent, logistics_pct: percent });

export const spendSchema = z.object({
  month: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, "Escolha o mês").transform((v) => `${v}-01`),
  source: z.string().trim().min(2, "Informe a origem").max(80, "Máximo de 80 caracteres"),
  amount: money.refine((v) => v === null || v > 0, "Informe quanto foi gasto").refine((v) => v !== null, "Informe quanto foi gasto"),
  note: optionalText(300),
});
