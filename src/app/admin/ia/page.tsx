import type { Metadata } from "next";
import Link from "next/link";
import { Settings2 } from "lucide-react";
import { ButtonLink, Card, FloatingSquares } from "@/components/ui";
import { isAiConfigured } from "@/lib/ai/claude";
import type { AiStatus, Turn } from "@/lib/ai/text";
import type { Permission } from "@/lib/auth/permissions";
import { can, requireStaff } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { Chat } from "./chat";
import { MindScene } from "./mind-scene";

export const metadata: Metadata = { title: "Inteligência artificial" };

/** Exemplos que a pessoa consegue ver respondidos, pelo acesso dela. */
const SUGGESTIONS: { text: string; needs: Permission[] }[] = [
  { text: "Quem devo procurar hoje?", needs: ["crm.read"] },
  { text: "Como estão as vendas deste mês?", needs: ["orders.read"] },
  { text: "Quais clientes estão comprando menos?", needs: ["orders.read", "customers.read"] },
  { text: "O que preciso comprar logo?", needs: ["orders.read", "inventory.read"] },
  { text: "Escreva uma mensagem para um cliente que parou de comprar", needs: ["orders.read", "customers.read"] },
  { text: "Quais pagamentos estão atrasados?", needs: ["orders.read"] },
  { text: "Que produtos estão parados no estoque?", needs: ["orders.read", "inventory.read"] },
  { text: "O que tenho para fazer hoje?", needs: [] },
];

export default async function AiPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const session = await requireStaff("ai.use");
  const asked = (await searchParams).conversa;
  const wanted = typeof asked === "string" && /^[0-9a-f-]{36}$/i.test(asked) ? asked : null;
  const supabase = await createClient();
  const [status, saved] = await Promise.all([
    supabase.rpc("ai_status"),
    wanted ? supabase.from("ai_questions").select("id, question, answer, sources, status, asked_at").eq("conversation_id", wanted).not("question", "is", null).order("asked_at").limit(100) : null,
  ]);
  const failed = status.error ?? saved?.error;
  if (failed) throw new Error(failed.message);
  const s = status.data as unknown as AiStatus, configured = isAiConfigured(), admin = can(session, "settings.write");
  // Interrompida pelo servidor: depois de um minuto e meio não vem mais resposta.
  const turns = ((saved?.data ?? []) as unknown as Turn[]).map((t) => (t.status === "running" && Date.now() - Date.parse(t.asked_at) > 90_000 ? { ...t, status: "failed" as const, answer: "A resposta não chegou. Tente de novo." } : t));

  return (
    <div className="space-y-5">
      <section className="brand-surface relative overflow-hidden rounded-3xl p-6 text-white shadow-card sm:p-8">
        <FloatingSquares />
        <div className="stagger-list relative">
          <h1 className="text-3xl font-bold leading-tight sm:text-4xl">LIBARA Intelligence</h1>
          <p className="mt-1.5 max-w-xl text-sm text-navy-100">Pergunte em português. A resposta usa os dados do sistema que você pode ver e mostra de onde veio.</p>
        </div>
      </section>
      {!configured || !s.on ? (
        <Card className="overflow-hidden px-6 pb-9 pt-7 text-center">
          <MindScene className="mx-auto w-56" />
          <h2 className="mt-4 text-lg font-semibold text-navy-950">{configured ? "A IA está desligada" : "Falta ligar a IA"}</h2>
          <p className="mx-auto mt-1.5 max-w-sm text-sm leading-relaxed text-neutral-600">
            {configured ? (admin ? "Ligue de novo nas Configurações quando quiser usar." : "Quem administra o sistema desligou a IA por enquanto.") : admin ? "As telas estão prontas. Falta a chave da conta na Anthropic, a empresa do Claude." : "Quem administra o sistema ainda precisa ligar a IA."}
          </p>
          {admin && <ButtonLink href="/admin/configuracoes/ia" className="mt-5">{configured ? "Abrir Configurações" : "Ver o que falta"}</ButtonLink>}
        </Card>
      ) : (
        <>
          <Chat conversation={turns.length ? wanted : null} turns={turns} left={s.left} limit={s.person}
            suggestions={SUGGESTIONS.filter((x) => x.needs.every((p) => can(session, p))).slice(0, 6).map((x) => x.text)} />
          <p className="text-center text-xs text-neutral-600">
            Nomes, valores e anotações usados na resposta vão para a Anthropic, a empresa que faz a IA. Telefone, e-mail e documentos são retirados antes.
            {admin && <> <Link href="/admin/configuracoes/ia" className="inline-flex items-center gap-1 font-medium underline"><Settings2 aria-hidden className="h-3 w-3" />Limites e consumo</Link></>}
          </p>
        </>
      )}
    </div>
  );
}
