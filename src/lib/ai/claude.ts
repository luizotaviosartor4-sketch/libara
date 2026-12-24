import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";
import { SYSTEM } from "./prompt";
import { linksIn, redactDeep, type Source } from "./text";
import { ToolError, type AiTool, type ToolContext } from "./tools";

/** Único arquivo que conhece o provedor. Para trocar, basta outro com a mesma função `answer`. */
export const isAiConfigured = () => Boolean(process.env.ANTHROPIC_API_KEY);
export const aiModel = () => process.env.ANTHROPIC_MODEL || "claude-haiku-5-5";

const MAX_ROUNDS = 6; // rodadas de consulta antes de ter que responder
const MAX_RESULT = 24_000; // letras por consulta

export type AnswerEvent = { t: "step"; v: string } | { t: "text"; v: string } | { t: "clear" };
export type Answer = { status: "done" | "refused" | "failed"; text: string; sources: Source[]; links: Set<string>; model: string; tokensIn: number; tokensOut: number; cost: number | null };
type Input = { question: string; context: string; history: { question: string; answer: string }[]; tools: AiTool[]; ctx: ToolContext; signal: AbortSignal; emit: (e: AnswerEvent) => void };

/** Dólares por milhão de tokens (entrada, saída, leitura e gravação do cache). Só para mostrar o consumo; a conta oficial é a da Anthropic. */
const PRICES: [RegExp, { in: number; out: number; read: number; write: number; /** quantas vezes custa mais acima de 100 mil tokens */ long?: number }][] = [
  [/haiku/, { in: 0.1, out: 0.5, read: 0.01, write: 0.125, long: 5 }],
  [/sonnet/, { in: 2, out: 10, read: 0.1, write: 2.5 }],
  [/opus/, { in: 4, out: 20, read: 0.2, write: 5 }],
];

type Usage = Anthropic.Beta.BetaUsage;
class Meter {
  tokensIn = 0; tokensOut = 0; cost: number | null = 0;
  constructor(readonly model: string) {}
  add(u: Usage | undefined) {
    if (!u) return;
    const read = u.cache_read_input_tokens ?? 0, write = u.cache_creation_input_tokens ?? 0, price = PRICES.find(([re]) => re.test(this.model))?.[1];
    this.tokensIn += u.input_tokens + read + write;
    this.tokensOut += u.output_tokens;
    this.cost = price && this.cost !== null ? this.cost + ((u.input_tokens * price.in + u.output_tokens * price.out + read * price.read + write * price.write) * (u.input_tokens + read + write > 100_000 ? (price.long ?? 1) : 1)) / 1e6 : null;
  }
}

function inputSchema(t: AiTool): Anthropic.Beta.BetaTool.InputSchema {
  const { $schema: _, ...schema } = z.toJSONSchema(t.schema, { io: "input" });
  return schema as Anthropic.Beta.BetaTool.InputSchema;
}

/** Troca de modelo no meio: o raciocínio e as consultas do que recusou não voltam para a conversa. */
function replayable(content: Anthropic.Beta.BetaContentBlock[]): Anthropic.Beta.BetaContentBlock[] {
  const last = content.findLastIndex((b) => b.type === "fallback");
  return last < 0 ? content : content.filter((b, i) => i >= last || !["thinking", "redacted_thinking", "tool_use"].includes(b.type));
}

async function runTool(block: Anthropic.Beta.BetaToolUseBlock, input: Input, found: { sources: Source[]; links: Set<string> }): Promise<Anthropic.Beta.BetaToolResultBlockParam> {
  const fail = (content: string) => ({ type: "tool_result" as const, tool_use_id: block.id, is_error: true, content });
  const tool = input.tools.find((t) => t.name === block.name);
  if (!tool) return fail("Consulta indisponível para quem está perguntando.");
  const parsed = tool.schema.safeParse(block.input);
  if (!parsed.success) return fail(JSON.stringify({ INVALID_JSON: JSON.stringify(block.input), problema: z.prettifyError(parsed.error) }));
  try {
    const { data, source } = await tool.run(parsed.data, input.ctx);
    const content = JSON.stringify(redactDeep(data));
    if (content.length > MAX_RESULT) return fail("A resposta ficou grande demais. Peça menos itens.");
    if (!found.sources.some((s) => s.href === source.href && s.label === source.label)) found.sources.push(source);
    for (const l of linksIn(content)) found.links.add(l);
    return { type: "tool_result", tool_use_id: block.id, content };
  } catch (e) {
    if (e instanceof ToolError) return fail(e.message);
    console.error("[ia] consulta", tool.name, e instanceof Error ? e.message : e);
    return fail("Não foi possível consultar agora. Diga que essa parte ficou sem resposta.");
  }
}

/** Texto para a pessoa quando o serviço falha. O detalhe técnico vai só para o registro do servidor. */
function explain(e: unknown, timedOut: boolean): string {
  if (timedOut) return "A resposta demorou demais. Tente uma pergunta mais direta.";
  if (e instanceof Anthropic.APIError && !(e instanceof Anthropic.APIConnectionError)) {
    console.error("[ia]", e.status, e.type, e.errorCode, e.requestID);
    if (e.type === "billing_error") return "A conta da IA está sem crédito. Avise quem cuida das Configurações.";
    if (e instanceof Anthropic.AuthenticationError || e instanceof Anthropic.PermissionDeniedError) return "A chave da IA não foi aceita. Avise quem cuida das Configurações.";
    if (e instanceof Anthropic.RateLimitError) return "Muitas perguntas ao mesmo tempo. Espere um minuto e tente de novo.";
    if (e instanceof Anthropic.BadRequestError || e instanceof Anthropic.NotFoundError) return "A IA não aceitou o pedido. Confira o crédito da conta e o modelo escolhido.";
  } else console.error("[ia]", e instanceof Error ? `${e.name}: ${e.message}` : e);
  return "A IA está fora do ar agora. Tente de novo em alguns minutos.";
}

export async function answer(input: Input): Promise<Answer> {
  const model = aiModel(), meter = new Meter(model), found = { sources: [] as Source[], links: new Set<string>() };
  const end = (status: Answer["status"], text: string): Answer => ({ status, text, ...found, model, tokensIn: meter.tokensIn, tokensOut: meter.tokensOut, cost: meter.cost });
  const client = new Anthropic({ maxRetries: 1 });
  const tools: Anthropic.Beta.BetaTool[] = input.tools.map((t) => ({ name: t.name, description: t.description, input_schema: inputSchema(t), eager_input_streaming: true }));
  const messages: Anthropic.Beta.BetaMessageParam[] = [
    ...input.history.flatMap((h) => [{ role: "user" as const, content: h.question }, { role: "assistant" as const, content: h.answer }]),
    { role: "user", content: `${input.context}\n\n${input.question}` },
  ];

  let stream: ReturnType<typeof client.beta.messages.stream> | undefined, retried = false;
  try {
    for (let round = 0; round <= MAX_ROUNDS; round++) {
      stream = client.beta.messages.stream({
        model, max_tokens: 8000, messages, tools,
        system: [{ type: "text", text: SYSTEM, cache_control: { type: "ephemeral" } }],
        cache_control: { type: "ephemeral" },
        thinking: { type: "adaptive" }, output_config: { effort: "medium" },
        ...(round === MAX_ROUNDS && { tool_choice: { type: "none" as const } }),
        // Se o modelo recusar por engano, a própria Anthropic tenta com outro. O Haiku não tem essa reserva.
        ...(!/haiku/.test(model) && { betas: ["server-side-fallback-2026-07-01" as const], fallbacks: "default" as const }),
      }, { signal: input.signal });
      stream.on("text", (v: string) => input.emit({ t: "text", v }));
      let message: Anthropic.Beta.BetaMessage;
      try {
        message = await stream.finalMessage();
      } catch (e) {
        // Conexão caída ou consulta ilegível: tenta a mesma rodada mais uma vez. Erro do serviço não.
        if ((e instanceof Anthropic.APIError && !(e instanceof Anthropic.APIConnectionError)) || input.signal.aborted || retried) throw e;
        meter.add(stream.currentMessage?.usage);
        retried = true; round--;
        input.emit({ t: "clear" });
        continue;
      }
      meter.add(message.usage);
      stream = undefined;
      const text = message.content.flatMap((b) => (b.type === "text" ? [b.text] : [])).join("").trim();
      if (message.stop_reason === "refusal") return end("refused", "Não posso ajudar com esse pedido. Tente perguntar de outro jeito.");
      if (message.stop_reason === "end_turn" && text) return end("done", text);
      const content = replayable(message.content), calls = content.filter((b) => b.type === "tool_use");
      if (message.stop_reason !== "tool_use" || !calls.length) {
        console.error("[ia] parou antes:", message.stop_reason);
        return message.stop_reason === "max_tokens" && text && !calls.length ? end("done", `${text}\n\n(A resposta ficou longa e foi cortada aqui.)`) : end("failed", "A IA não conseguiu terminar a resposta. Tente uma pergunta mais direta.");
      }
      input.emit({ t: "clear" });
      for (const step of new Set(calls.map((c) => input.tools.find((t) => t.name === c.name)?.step ?? "Consultando"))) input.emit({ t: "step", v: step });
      messages.push({ role: "assistant", content });
      messages.push({ role: "user", content: await Promise.all(calls.map((c) => runTool(c, input, found))) });
      input.emit({ t: "step", v: "Escrevendo a resposta" });
    }
    return end("failed", "A pergunta precisou de consultas demais. Tente dividir em partes.");
  } catch (e) {
    meter.add(stream?.currentMessage?.usage);
    return end("failed", explain(e, input.signal.aborted));
  }
}
