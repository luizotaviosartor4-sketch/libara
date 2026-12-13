import "server-only";
import Anthropic from "@anthropic-ai/sdk";

/**
 * Integração com a API do Claude (Anthropic) para o assistente comercial.
 * Sem ANTHROPIC_API_KEY e ANTHROPIC_MODEL a funcionalidade aparece como "não configurada":
 * nada é simulado. O modelo é escolhido por variável de ambiente, nunca fixado no código.
 */
export function aiStatus(): { configured: boolean; missing: string[] } {
  const missing = ["ANTHROPIC_API_KEY", "ANTHROPIC_MODEL"].filter((v) => !process.env[v]);
  return { configured: missing.length === 0, missing };
}

export type ChatTurn = { role: "user" | "assistant"; content: string };

export type AskResult = { ok: true; text: string } | { ok: false; error: string };

export async function askClaude(system: string, turns: ChatTurn[]): Promise<AskResult> {
  const status = aiStatus();
  if (!status.configured) return { ok: false, error: `Assistente não configurado. Falta: ${status.missing.join(", ")}.` };

  const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY, timeout: 90_000, maxRetries: 2 });
  try {
    const response = await client.messages.create({
      model: process.env.ANTHROPIC_MODEL!,
      max_tokens: 4000,
      system,
      messages: turns,
    });
    if (response.stop_reason === "refusal") {
      return { ok: false, error: "O assistente não respondeu a esta pergunta. Tente reformular." };
    }
    const text = response.content.flatMap((b) => (b.type === "text" ? [b.text] : [])).join("\n").trim();
    if (!text) return { ok: false, error: "O assistente não devolveu texto. Tente de novo." };
    return { ok: true, text: response.stop_reason === "max_tokens" ? `${text}\n\n(Resposta cortada por tamanho.)` : text };
  } catch (err) {
    if (err instanceof Anthropic.AuthenticationError) return { ok: false, error: "A chave da API do Claude foi recusada. Confira ANTHROPIC_API_KEY." };
    if (err instanceof Anthropic.NotFoundError) return { ok: false, error: "O modelo configurado em ANTHROPIC_MODEL não foi encontrado." };
    if (err instanceof Anthropic.RateLimitError) return { ok: false, error: "Limite de uso da API atingido. Tente em alguns minutos." };
    if (err instanceof Anthropic.APIError) return { ok: false, error: "A API do Claude devolveu um erro. Tente de novo em instantes." };
    return { ok: false, error: "Não foi possível falar com o assistente agora." };
  }
}
