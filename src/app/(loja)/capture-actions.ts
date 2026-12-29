"use server";

import type { z } from "zod";
import { dbErrorMessage, textValues, type ActionState } from "@/lib/actions/result";
import { TRACK_KEYS, type Audience } from "@/lib/acquisition";
import { createClient } from "@/lib/supabase/server";
import { buyerFormSchema, privacyFormSchema, supplierFormSchema } from "@/lib/validation/acquisition";
import { fieldErrors } from "@/lib/validation/schemas";
import { visitorKey } from "@/lib/visitor";

const LIMIT = "Recebemos muitos envios agora. Tente de novo mais tarde.";
/** Campo escondido que só programas preenchem: responde como se tivesse dado certo e não grava nada. */
const isRobot = (values: Record<string, string>) => Boolean(values.site);

async function capture(audience: Audience, schema: z.ZodType, formData: FormData): Promise<ActionState> {
  const values = textValues(formData);
  const parsed = schema.safeParse(values);
  if (!parsed.success) return { fields: fieldErrors(parsed.error), values };
  if (isRobot(values)) return { ok: true };
  const data = Object.fromEntries(Object.entries({ ...(parsed.data as Record<string, unknown>), consent: true }).filter(([, v]) => v !== null && (v as unknown) !== ""));
  const track = Object.fromEntries([...TRACK_KEYS, "referrer"].flatMap((k) => (values[k] ? [[k, values[k]!.slice(0, 200)]] : [])));
  const { data: result, error } = await (await createClient()).rpc("public_capture", { p_audience: audience, p_data: data as never, p_track: track, p_visitor: await visitorKey() });
  if (error) return { error: dbErrorMessage(error).replace("Não foi possível salvar", "Não foi possível enviar"), values };
  if (result === "limit") return { error: LIMIT, values };
  if (result === "closed") return { error: "Este formulário está fechado no momento.", values };
  return { ok: true };
}
export async function supplierFormAction(_prev: ActionState, formData: FormData): Promise<ActionState> { return capture("supplier", supplierFormSchema, formData); }
export async function buyerFormAction(_prev: ActionState, formData: FormData): Promise<ActionState> { return capture("buyer", buyerFormSchema, formData); }

export async function privacyFormAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const values = textValues(formData);
  const parsed = privacyFormSchema.safeParse(values);
  if (!parsed.success) return { fields: fieldErrors(parsed.error), values };
  const done = { ok: true, message: parsed.data.kind === "opt_out" ? "Pronto. Este contato não será mais procurado pela LIBARA." : "Pedido recebido. A resposta sai em até 15 dias, pelo contato que você informou." };
  if (isRobot(values)) return done;
  const { data, error } = await (await createClient()).rpc("public_privacy_request", { p_data: parsed.data, p_visitor: await visitorKey() });
  if (error) return { error: dbErrorMessage(error).replace("Não foi possível salvar", "Não foi possível enviar"), values };
  return data === "limit" ? { error: LIMIT, values } : done;
}
