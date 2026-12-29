import { z } from "zod";
import { ANSWER_FIELDS, unknownVars } from "@/lib/crm/scripts";

export const scriptSchema = z.object({
  id: z.union([z.literal(""), z.string().uuid()]).default(""),
  kind: z.enum(["main", "question", "library"], "Escolha o tipo"),
  audience: z.union([z.literal(""), z.enum(["buyer", "customer", "supplier"])], "Escolha com quem se fala").transform((v) => v || null),
  title: z.string().trim().min(2, "Dê um título").max(80, "Máximo de 80 caracteres"),
  body: z.string().trim().min(2, "Escreva a mensagem").max(1500, "Máximo de 1.500 caracteres").superRefine((v, ctx) => {
    const bad = unknownVars(v);
    if (bad.length) ctx.addIssue({ code: "custom", message: `O sistema não conhece ${bad.join(", ")}. Use {nome}, {empresa}, {cidade} ou {eu}` });
  }),
  field: z.string().default("").transform((v) => v || null),
  position: z.string().trim().default("").refine((v) => v === "" || /^\d{1,3}$/.test(v), "De 0 a 999").transform((v) => Number(v || 0)),
}).refine((v) => v.kind === "library" || v.audience, { path: ["audience"], message: "Escolha com quem se fala", when: () => true })
  .refine((v) => !v.field || (v.kind === "question" && (v.audience === "buyer" || v.audience === "supplier") && v.field in ANSWER_FIELDS[v.audience]), { path: ["field"], message: "Este campo não existe neste cadastro", when: () => true });
