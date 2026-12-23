import { z } from "zod";
import { PAYMENT_METHODS, type PaymentMethod } from "../orders";
import { todayBR } from "../proposals";
import { optionalText } from "./admin";
import { money } from "./leads";
import { UF } from "./uf";

const day = z.string().refine((v) => /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v)), "Data inválida");
const value = money.refine((v) => v !== null && v > 0, "Informe o valor").transform((v) => v!);

export const confirmSchema = z.object({
  method: z.enum(Object.keys(PAYMENT_METHODS) as [PaymentMethod, ...PaymentMethod[]], "Escolha a forma de pagamento"),
  installments: z.array(z.object({ due_date: day, amount: value })).max(24, "Use até 24 parcelas"),
});
export type ConfirmInput = { method: string; installments: { due_date: string; amount: string }[] };

const text = (max: number, message: string) => z.string().trim().min(1, message).max(max, `Máximo de ${max} caracteres`);
export const addressSchema = z.object({
  recipient: text(120, "Informe quem recebe"),
  zip_code: z.string().transform((v) => v.replace(/\D/g, "")).refine((v) => v.length === 8, "CEP com 8 números"),
  street: text(160, "Informe a rua"),
  number: text(20, "Informe o número, ou S/N"),
  complement: optionalText(80),
  district: text(100, "Informe o bairro"),
  city: text(100, "Informe a cidade"),
  state: z.enum(UF, "Escolha o estado"),
});

export const receiveSchema = z.object({
  amount: value,
  date: day.refine((v) => v <= todayBR(), "A data não pode ser futura"),
});
