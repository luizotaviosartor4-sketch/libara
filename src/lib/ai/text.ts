/** Textos da inteligência artificial: o que sai para fora do sistema e como a resposta aparece na tela. */

const SECRETS: RegExp[] = [
  /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g, // e-mail
  /(?<![\d.,/-])\d{2}\.?\d{3}\.?\d{3}\/?\d{4}-?\d{2}(?![\d,-])/g, // CNPJ
  /(?<![\d.,/-])\d{3}\.\d{3}\.\d{3}-?\d{2}(?!\d)/g, // CPF
  /(?<![\d.,/-])\d{5}-\d{3}(?!\d)/g, // CEP
  /(?:\+?55[\s-]?)?\(\d{2}\)\s?\d{4,5}[\s.-]?\d{4}(?!\d)/g, // telefone com DDD entre parênteses
  /(?<![\d.,/-])(?:\+?55[\s-]?)?\d{2}[\s-]?9\d{4}[\s.-]?\d{4}(?![\d,])/g, // celular
  /(?<![\d.,/-])\d{2}\s\d{4}-\d{4}(?!\d)/g, // fixo com traço
  /(?<![\d.,/-])\d{10,11}(?![\d,.])/g, // só os números: CPF ou telefone com DDD
];
/** Tira telefone, e-mail, CPF, CNPJ e CEP antes de enviar o texto para a IA. */
export const redact = (text: string) => SECRETS.reduce((t, re) => t.replace(re, "[removido]"), text);

/** O mesmo, em todos os textos de uma resposta do sistema. Endereços de tela ("link") e datas ficam como estão. */
export function redactDeep(value: unknown): unknown {
  if (typeof value === "string") return value.startsWith("/admin/") ? value : redact(value);
  if (Array.isArray(value)) return value.map(redactDeep);
  if (value && typeof value === "object") return Object.fromEntries(Object.entries(value).filter(([, v]) => v !== null && v !== undefined && v !== "").map(([k, v]) => [k, redactDeep(v)]));
  return value;
}

const LINK = /\[([^\]\n]+)\]\(([^)\s]*)\)/g;
/** Todos os endereços de tela citados num texto ou numa resposta do sistema. */
export const linksIn = (text: string): string[] => text.match(/\/admin\/[\w/?=&.-]*[\w]/g) ?? [];
/** Só ficam links para telas que o sistema informou; os outros viram texto comum. */
export const keepLinks = (text: string, allowed: ReadonlySet<string>) => text.replace(LINK, (all, label: string, href: string) => (allowed.has(href) ? all : label));

export type Inline = { text: string; bold?: boolean; href?: string };
export type Block = { type: "text" | "title"; parts: Inline[] } | { type: "list"; ordered: boolean; items: Inline[][] } | { type: "message"; text: string; open: boolean };

/** Negrito e links internos. Qualquer outra marcação aparece como texto. */
export function inline(text: string): Inline[] {
  const out: Inline[] = [];
  let bold = false;
  for (const piece of text.split(/(\*\*|\[[^\]\n]+\]\([^)\s]*\))/)) {
    if (piece === "**") { bold = !bold; continue; }
    if (!piece) continue;
    const link = /^\[([^\]\n]+)\]\(([^)\s]*)\)$/.exec(piece);
    const part: Inline = link ? { text: link[1]!, ...(/^\/admin(?:\/[\w-]+)*(?:\?[\w=&.-]*)?$/.test(link[2]!) && { href: link[2]! }) } : { text: piece };
    out.push(bold ? { ...part, bold } : part);
  }
  return out;
}

/** Resposta em blocos: parágrafos, títulos, listas e mensagens prontas para copiar (```mensagem). Aceita texto pela metade. */
export function blocks(text: string): Block[] {
  const out: Block[] = [];
  let message: string[] | null = null, para: string[] = [];
  const flush = () => { if (para.length) out.push({ type: "text", parts: inline(para.join("\n")) }); para = []; };
  for (const line of text.replace(/\r/g, "").split("\n")) {
    if (/^\s*```/.test(line)) {
      if (message) { out.push({ type: "message", text: message.join("\n").trim(), open: false }); message = null; } else { flush(); message = []; }
      continue;
    }
    if (message) { message.push(line); continue; }
    const item = /^\s*(?:[-*•]|(\d+)[.)])\s+(.*)$/.exec(line), title = /^\s*#{1,6}\s+(.*)$/.exec(line);
    if (item) {
      flush();
      const last = out.at(-1), ordered = Boolean(item[1]);
      if (last?.type === "list" && last.ordered === ordered) last.items.push(inline(item[2]!)); else out.push({ type: "list", ordered, items: [inline(item[2]!)] });
    } else if (title) { flush(); out.push({ type: "title", parts: inline(title[1]!.replace(/\*\*/g, "")) }); }
    else if (!line.trim()) flush();
    else para.push(line.trim());
  }
  flush();
  if (message) out.push({ type: "message", text: message.join("\n").trim(), open: true });
  return out;
}

export type Source = { label: string; href: string };
export type AiStatus = { on: boolean; person: number; company: number; left: number; mine_left: number };
export type Turn = { id: string; question: string; answer: string | null; sources: Source[]; status: "running" | "done" | "refused" | "failed"; asked_at: string };
/** O que o servidor manda enquanto responde, uma linha de JSON por vez. */
export type AiEvent =
  | { t: "start"; id: string; conversation: string; left: number }
  | { t: "step"; v: string } | { t: "text"; v: string } | { t: "clear" }
  | { t: "end"; status: "done" | "refused" | "failed"; answer: string; sources: Source[] };

export const aiSettings = (v: unknown) => {
  const s = (v && typeof v === "object" ? v : {}) as { on?: boolean; person?: number; company?: number };
  return { on: s.on !== false, person: s.person ?? 20, company: s.company ?? 60 };
};
/** Custo em dólar, com os centavos que importam. */
export const usd = (n: number) => `US$ ${n.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: n < 0.1 ? 3 : 2 })}`;

/** Texto ainda sendo escrito: esconde o link pela metade. Os links só funcionam no fim, depois de conferidos. */
export const draft = (text: string) => keepLinks(text.replace(/\[[^\]\n]*(?:\]\([^)\n]*|\])?$/, (m) => (m.includes("](") ? m.slice(1, m.indexOf("](")) : m.replace(/^\[|\]$/g, ""))), new Set());
