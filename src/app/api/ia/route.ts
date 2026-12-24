import { after, NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { dbErrorMessage } from "@/lib/actions/result";
import { answer, isAiConfigured, type Answer } from "@/lib/ai/claude";
import { context } from "@/lib/ai/prompt";
import { keepLinks, linksIn, redact, type AiEvent } from "@/lib/ai/text";
import { toolsFor } from "@/lib/ai/tools";
import { can, getSession } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import type { Json } from "@/types/database";

export const maxDuration = 60;
const TIME_LIMIT = 50_000; // sobra tempo para gravar a resposta antes do limite acima

const body = z.object({ question: z.string().trim().min(2, "Escreva uma pergunta").max(1000, "Escreva uma pergunta de até 1.000 letras"), conversation: z.uuid().nullish() });
const refuse = (error: string, status: number) => NextResponse.json({ error }, { status });

/** Responde em linhas de JSON (AiEvent), conforme a resposta é escrita. */
export async function POST(request: NextRequest) {
  // Só a própria tela pode perguntar: outro site não gasta o limite de quem está com a sessão aberta.
  const origin = request.headers.get("origin");
  if (!origin || !URL.canParse(origin) || new URL(origin).host !== request.headers.get("host")) return refuse("Pedido recusado.", 403);
  const session = await getSession();
  if (!session) return refuse("Sua sessão terminou. Entre de novo.", 401);
  if (session.profile.kind !== "staff" || !session.profile.is_active || !can(session, "ai.use")) return refuse("Você não tem permissão para usar a inteligência artificial.", 403);
  const parsed = body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return refuse(parsed.error.issues[0]?.message ?? "Pergunta inválida.", 400);
  if (!isAiConfigured()) return refuse("A inteligência artificial ainda não foi ligada.", 503);

  const db = await createClient();
  const asked = await db.rpc("ai_ask", { p_conversation: (parsed.data.conversation ?? null) as string, p_question: parsed.data.question });
  if (asked.error) return refuse(dbErrorMessage(asked.error), 429);
  const q = asked.data as unknown as { id: string; ticket: string; conversation: string; left: number; history: { question: string; answer: string }[] };

  let send: (e: AiEvent) => void = () => {}, close = () => {};
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      const encoder = new TextEncoder();
      // Se a pessoa sair da tela, a resposta continua e fica guardada na conversa.
      const quiet = (fn: () => void) => { try { fn(); } catch { send = () => {}; } };
      send = (e) => quiet(() => controller.enqueue(encoder.encode(`${JSON.stringify(e)}\n`)));
      close = () => quiet(() => controller.close());
    },
    cancel() { send = () => {}; close = () => {}; },
  });

  const work = (async () => {
    send({ t: "start", id: q.id, conversation: q.conversation, left: q.left });
    let r: Answer;
    try {
      r = await answer({
        question: redact(parsed.data.question), context: context(session.profile.full_name, session.profile.staff_role),
        history: q.history.map((h) => ({ question: redact(h.question), answer: h.answer })),
        tools: toolsFor(session.permissions), ctx: { db, userId: session.userId, permissions: session.permissions },
        signal: AbortSignal.timeout(TIME_LIMIT), emit: (e) => send(e),
      });
    } catch (e) {
      console.error("[ia]", e);
      r = { status: "failed", text: "Algo deu errado. Tente de novo.", sources: [], links: new Set(), model: "", tokensIn: 0, tokensOut: 0, cost: null };
    }
    const known = new Set([...r.links, ...q.history.flatMap((h) => linksIn(h.answer))]);
    const text = keepLinks(r.text, known).slice(0, 20_000), sources = r.status === "done" ? r.sources : [];
    const saved = await db.rpc("ai_finish", { p_id: q.id, p_ticket: q.ticket, p_status: r.status, p_answer: text, p_sources: sources as unknown as Json, p_model: r.model, p_in: r.tokensIn, p_out: r.tokensOut, p_cost: r.cost as number });
    if (saved.error) console.error("[ia] gravar", saved.error.code, saved.error.message);
    send({ t: "end", status: r.status, answer: text, sources });
    close();
  })();
  after(work);
  return new Response(stream, { headers: { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-store, no-transform", "X-Accel-Buffering": "no" } });
}
