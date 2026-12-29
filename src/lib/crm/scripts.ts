/** Scripts de WhatsApp: textos com trechos preenchidos pelo sistema (sem banco nem navegador: testável). */
import { CONDITIONS } from "../lots";
import { IDLE_TIMES } from "../acquisition";

export type ScriptKind = "main" | "question" | "library";
export type ScriptAudience = "buyer" | "customer" | "supplier";
/** Cadastros que têm WhatsApp. O fornecedor já fechado usa as mensagens de fornecedor. */
export type ContactEntity = "lead" | "customer" | "supplier_lead" | "supplier";
export const AUDIENCE_OF: Record<ContactEntity, ScriptAudience> = { lead: "buyer", customer: "customer", supplier_lead: "supplier", supplier: "supplier" };
export const SCRIPT_AUDIENCES: Record<ScriptAudience, string> = { buyer: "Lojas novas", customer: "Clientes", supplier: "Fornecedores" };
export const SCRIPT_KINDS: Record<ScriptKind, { label: string; one: string; hint: string }> = {
  main: { label: "Nosso script", one: "etapa", hint: "A conversa padrão da LIBARA, passo a passo." },
  question: { label: "Qualificação", one: "pergunta", hint: "O que perguntar para saber se vale a pena. A resposta vai para o cadastro." },
  library: { label: "Biblioteca", one: "mensagem", hint: "Mensagens prontas para cada situação." },
};
export type Script = { id: string; kind: ScriptKind; audience: ScriptAudience | null; title: string; body: string; field: string | null; position: number; active: boolean; created_by: string | null };

export type ScriptVars = { nome?: string | null; empresa?: string | null; cidade?: string | null; eu?: string | null };
export const SCRIPT_VARS: { id: keyof ScriptVars; label: string }[] = [
  { id: "nome", label: "Nome da pessoa" }, { id: "empresa", label: "Nome da empresa" }, { id: "cidade", label: "Cidade" }, { id: "eu", label: "Meu nome" },
];
const IDS = SCRIPT_VARS.map((v) => v.id).join("|");

/** Primeiro nome, com só a inicial maiúscula quando veio tudo em maiúsculas. */
export function firstName(name: string | null | undefined): string {
  const first = (name ?? "").trim().split(/\s+/)[0] ?? "";
  return first.length > 2 && first === first.toUpperCase() ? first[0] + first.slice(1).toLowerCase() : first;
}

/** Preenche os trechos entre chaves. Sem o nome, tira a saudação com nome; o resto vira [trecho], que precisa ser trocado. */
export function fillScript(body: string, vars: ScriptVars): string {
  const nome = firstName(vars.nome);
  let text = body;
  if (!nome) text = text.replace(/,\s*\{nome\}/gi, "").replace(/(^|\n)\{nome\},\s*(\p{L})/giu, (_, start: string, c: string) => start + c.toUpperCase());
  return text.replace(new RegExp(`\\{(${IDS})\\}`, "gi"), (_, id: string) => {
    const key = id.toLowerCase() as keyof ScriptVars, value = key === "nome" ? nome : key === "eu" ? firstName(vars.eu) : vars[key]?.trim();
    return value || `[${key}]`;
  });
}
/** Trechos que ainda faltam trocar antes de enviar. */
export const missingIn = (text: string): string[] => [...new Set([...text.matchAll(new RegExp(`\\[(${IDS})\\]|\\{(${IDS})\\}`, "gi"))].map((m) => m[0]))];
/** Chaves que o sistema não conhece, para avisar quem escreve o script. */
export const unknownVars = (body: string): string[] => [...new Set([...body.matchAll(/\{([^{}\n]{1,30})\}/g)].filter((m) => !new RegExp(`^(${IDS})$`, "i").test(m[1]!)).map((m) => m[0]))];

export const waLink = (url: string, text: string) => `${url}?text=${encodeURIComponent(text)}`;

export type AnswerField = { label: string; input: "text" | "number" | "money" | "select"; options?: Record<string, string>; placeholder?: string };
/** Campos do cadastro que uma pergunta pode preencher. Espelha a regra do banco (message_scripts_field_chk). */
export const ANSWER_FIELDS: Record<"buyer" | "supplier", Record<string, AnswerField>> = {
  buyer: {
    products_sold: { label: "Produtos comercializados", input: "text", placeholder: "Tênis, bolsas e mochilas" },
    purchase_potential: { label: "Potencial de compra por mês (R$)", input: "money", placeholder: "5.000,00" },
    document: { label: "CNPJ", input: "text", placeholder: "00.000.000/0000-00" },
    contact_name: { label: "Responsável pela compra", input: "text" },
    city: { label: "Cidade", input: "text" },
  },
  supplier: {
    products: { label: "O que ela tem em estoque", input: "text", placeholder: "800 mochilas escolares" },
    quantity: { label: "Quantidade", input: "number", placeholder: "500" },
    condition: { label: "Condição", input: "select", options: CONDITIONS },
    idle_time: { label: "Parado há", input: "select", options: IDLE_TIMES },
    asked_value: { label: "Valor desejado pelo total (R$)", input: "money", placeholder: "20.000,00" },
    document: { label: "CNPJ", input: "text", placeholder: "00.000.000/0000-00" },
    contact_name: { label: "Com quem falar", input: "text" },
    city: { label: "Cidade", input: "text" },
  },
};
export const answerField = (audience: ScriptAudience | null, field: string | null): AnswerField | null => (field && (audience === "buyer" || audience === "supplier") ? ANSWER_FIELDS[audience][field] ?? null : null);
