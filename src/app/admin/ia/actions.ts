"use server";

import { z } from "zod";
import { dbErrorMessage, type ActionState } from "@/lib/actions/result";
import { requireStaff } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";

export type Conversation = { id: string; title: string; at: string; questions: number };

/** Conversas da própria pessoa, da mais recente para a mais antiga. O título é a primeira pergunta. */
export async function listConversationsAction(): Promise<{ list?: Conversation[]; error?: string }> {
  await requireStaff("ai.use");
  const { data, error } = await (await createClient()).from("ai_questions").select("conversation_id, question, asked_at").not("question", "is", null).order("asked_at", { ascending: false }).limit(300);
  if (error) return { error: dbErrorMessage(error) };
  const byId = new Map<string, Conversation>();
  for (const q of data) {
    const c = byId.get(q.conversation_id);
    if (c) { c.title = q.question!; c.questions++; } else byId.set(q.conversation_id, { id: q.conversation_id, title: q.question!, at: q.asked_at, questions: 1 });
  }
  return { list: [...byId.values()].slice(0, 40) };
}

export async function forgetConversationAction(id: string): Promise<ActionState> {
  await requireStaff("ai.use");
  if (!z.uuid().safeParse(id).success) return { error: "Conversa não encontrada" };
  const { error } = await (await createClient()).rpc("ai_forget", { p_conversation: id });
  return error ? { error: dbErrorMessage(error) } : { ok: true, message: "Conversa apagada." };
}
