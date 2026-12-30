import { z } from "zod";
import { parseQty } from "../products";
import { OFFER_DAYS } from "../offers";
import { optionalText } from "./admin";
import { money } from "./leads";

const quantity = z.string().transform((v, ctx) => {
  const n = parseQty(v);
  if (n === null || !(n > 0) || n > 999_999) { ctx.addIssue({ code: "custom", message: n === null ? "Informe a quantidade" : "Quantidade inválida. Exemplo: 50" }); return z.NEVER; }
  return n;
});
const price = money.refine((v) => v !== null && v > 0, "Informe o preço por unidade").transform((v) => v!);

/** O lojista propõe. Preço da loja, estoque e mínimos são conferidos no banco: make_offer(). */
export const offerSchema = z.object({ product: z.string().uuid(), quantity, price, note: optionalText(300) });
/** O lojista confirma o que a LIBARA respondeu. */
export const closeOfferSchema = z.object({
  id: z.string().uuid(), quantity: z.number().positive(), price: z.number().positive(), pickup: z.boolean(), address: z.string().uuid().nullable(), notes: z.string().max(500, "Máximo de 500 caracteres"),
  rules: z.array(z.string().max(8000)).max(1),
});
/** A equipe responde. "from" é a situação que estava na tela. */
export const answerSchema = z.object({
  id: z.string().uuid(), from: z.enum(["open", "answered"]), quantity, price, note: optionalText(300),
  days: z.coerce.number().refine((n) => (OFFER_DAYS as readonly number[]).includes(n), "Escolha o prazo"),
});
export const refuseSchema = z.object({ id: z.string().uuid(), from: z.enum(["open", "answered"]), note: optionalText(300) });
