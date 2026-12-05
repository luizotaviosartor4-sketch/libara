import { z } from "zod";
import { isValidCNPJ, isValidCPF, normalizeDocument } from "./documents";

const onlyDigits = (s: string) => s.replace(/\D/g, "");

export const passwordSchema = z
  .string()
  .min(8, "Mínimo de 8 caracteres")
  .max(72, "Máximo de 72 caracteres")
  .regex(/[A-Za-z]/, "Use ao menos uma letra")
  .regex(/\d/, "Use ao menos um número");

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email("E-mail inválido"),
  password: z.string().min(1, "Informe a senha"),
  next: z.string().optional(),
});

export const UF = [
  "AC", "AL", "AP", "AM", "BA", "CE", "DF", "ES", "GO", "MA", "MT", "MS", "MG", "PA",
  "PB", "PR", "PE", "PI", "RJ", "RN", "RS", "RO", "RR", "SC", "SP", "SE", "TO",
] as const;

export const signupSchema = z
  .object({
    customer_type: z.enum(["company", "retailer", "reseller"]),
    person_type: z.enum(["PJ", "PF"]),
    document: z.string().transform(normalizeDocument),
    legal_name: z.string().trim().min(3, "Informe a razão social / nome completo").max(200),
    trade_name: z.string().trim().max(200).optional().or(z.literal("")),
    state_registration: z.string().trim().max(30).optional().or(z.literal("")),
    contact_name: z.string().trim().min(3, "Informe o nome do responsável").max(120),
    phone: z
      .string()
      .transform(onlyDigits)
      .refine((v) => v.length === 10 || v.length === 11, "Telefone com DDD"),
    email: z.string().trim().toLowerCase().email("E-mail inválido"),
    password: passwordSchema,
    password_confirm: z.string(),
    business_segment: z.string().trim().max(120).optional().or(z.literal("")),
    address: z.object({
      zip_code: z
        .string()
        .transform(onlyDigits)
        .refine((v) => v.length === 8, "CEP inválido"),
      street: z.string().trim().min(2, "Informe a rua").max(200),
      number: z.string().trim().min(1, "Informe o número").max(20),
      complement: z.string().trim().max(100).optional().or(z.literal("")),
      district: z.string().trim().min(2, "Informe o bairro").max(100),
      city: z.string().trim().min(2, "Informe a cidade").max(100),
      state: z.enum(UF, { message: "UF inválida" }),
    }),
    accept_terms: z.literal("on", { message: "É preciso aceitar os termos" }),
  });

/**
 * Valida o cadastro reunindo TODOS os erros de uma vez. As checagens cruzadas
 * (documento conforme PF/PJ, confirmação de senha) rodam mesmo quando outros campos
 * falham; com superRefine o Zod as pularia, e o usuário veria os erros em etapas.
 */
export function validateSignup(
  raw: Record<string, unknown>,
): { ok: true; data: SignupInput } | { ok: false; errors: Record<string, string> } {
  const parsed = signupSchema.safeParse(raw);
  const errors = parsed.success ? {} : fieldErrors(parsed.error);

  const doc = normalizeDocument(String(raw.document ?? ""));
  if (!errors.document) {
    const pj = raw.person_type !== "PF";
    if (!(pj ? isValidCNPJ(doc) : isValidCPF(doc))) errors.document = pj ? "CNPJ inválido" : "CPF inválido";
  }
  if (!errors.password_confirm && raw.password !== raw.password_confirm) {
    errors.password_confirm = "As senhas não conferem";
  }

  if (parsed.success && Object.keys(errors).length === 0) return { ok: true, data: parsed.data };
  return { ok: false, errors };
}

export type SignupInput = z.infer<typeof signupSchema>;

export const resetRequestSchema = z.object({ email: z.string().trim().toLowerCase().email("E-mail inválido") });
export const newPasswordSchema = z
  .object({ password: passwordSchema, password_confirm: z.string() })
  .refine((d) => d.password === d.password_confirm, { path: ["password_confirm"], message: "As senhas não conferem" });

/** Converte FormData com chaves "address.zip_code" em objeto aninhado. */
export function formDataToObject(fd: FormData): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [key, value] of fd.entries()) {
    if (typeof value !== "string") continue;
    const parts = key.split(".");
    let cur = out as Record<string, unknown>;
    parts.forEach((p, i) => {
      if (i === parts.length - 1) cur[p] = value;
      else cur = (cur[p] ??= {}) as Record<string, unknown>;
    });
  }
  return out;
}

/** Erros do Zod como { "campo.subcampo": "mensagem" } para exibir no formulário. */
export function fieldErrors(error: z.ZodError): Record<string, string> {
  const out: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = issue.path.join(".");
    if (!out[key]) out[key] = issue.message;
  }
  return out;
}
