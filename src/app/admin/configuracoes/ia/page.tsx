import type { Metadata } from "next";
import { CircleCheck, CircleDashed } from "lucide-react";
import { BarList } from "@/components/charts/bar-list";
import { Badge, Card } from "@/components/ui";
import { isAiConfigured } from "@/lib/ai/claude";
import { aiSettings, usd } from "@/lib/ai/text";
import { requireStaff } from "@/lib/auth/session";
import { monthName } from "@/lib/intel";
import { todayBR } from "@/lib/proposals";
import { createClient } from "@/lib/supabase/server";
import { AiSettingsForm } from "./form";

export const metadata: Metadata = { title: "Inteligência artificial" };
type Usage = { questions: number; failed: number; cost: number; people: { name: string; questions: number; cost: number }[] };
const STEPS = [
  "Crie uma conta para empresas na Anthropic, em platform.claude.com. É separada do aplicativo Claude.",
  "Coloque crédito e defina um limite de gasto por mês na própria conta.",
  "Crie uma chave de API. Ela é uma senha: não mande por mensagem para ninguém.",
  "Na Vercel, abra o projeto, Settings, Environment Variables, e salve com o nome ANTHROPIC_API_KEY.",
  "Ainda na Vercel, abra Deployments e faça Redeploy.",
];

export default async function AiSettingsPage() {
  await requireStaff("settings.write");
  const supabase = await createClient();
  const [saved, usage] = await Promise.all([supabase.from("settings").select("value").eq("key", "ai").maybeSingle(), supabase.rpc("ai_usage")]);
  const failed = saved.error ?? usage.error;
  if (failed) throw new Error(failed.message);
  const s = aiSettings(saved.data?.value), u = usage.data as unknown as Usage, configured = isAiConfigured();
  const answered = u.questions - u.failed;
  return (
    <div className="max-w-3xl space-y-5">
      <Card className="p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-semibold text-navy-950">Conta da Anthropic</h2>
          <Badge tone={configured ? "green" : "amber"}>{configured ? "Chave cadastrada" : "Falta a chave"}</Badge>
        </div>
        {configured ? <p className="mt-2 flex items-start gap-2 text-sm text-neutral-600"><CircleCheck aria-hidden className="mt-0.5 h-4 w-4 shrink-0 text-accent-700" />A IA pode responder. O gasto é cobrado pela Anthropic, na conta da empresa.</p> : (
          <ol className="stagger-list mt-3 space-y-2.5 text-sm text-neutral-700">
            {STEPS.map((t, i) => <li key={t} className="flex gap-3"><span aria-hidden className="mt-px grid h-6 w-6 shrink-0 place-items-center rounded-lg bg-navy-950 text-xs font-semibold text-accent-500">{i + 1}</span><span className="min-w-0 break-words">{t}</span></li>)}
          </ol>
        )}
      </Card>
      <AiSettingsForm initial={{ on: s.on ? "on" : "", person: String(s.person), company: String(s.company) }} />
      <Card className="p-5 sm:p-6">
        <h2 className="font-semibold text-navy-950">Uso em {monthName(todayBR())}</h2>
        {!u.questions ? <p className="mt-2 flex items-center gap-2 text-sm text-neutral-600"><CircleDashed aria-hidden className="h-4 w-4" />Nenhuma pergunta neste mês.</p> : (
          <>
            <dl className="mt-3 grid grid-cols-2 gap-3 text-sm sm:grid-cols-3">
              <div><dt className="text-neutral-600">Respostas</dt><dd className="text-2xl font-semibold tabular-nums text-navy-950">{answered.toLocaleString("pt-BR")}</dd></div>
              <div><dt className="text-neutral-600">Custo estimado</dt><dd className="text-2xl font-semibold tabular-nums text-navy-950">{usd(u.cost)}</dd></div>
              {answered > 0 && <div><dt className="text-neutral-600">Por resposta</dt><dd className="text-2xl font-semibold tabular-nums text-navy-950">{usd(u.cost / answered)}</dd></div>}
            </dl>
            <div className="mt-5"><BarList empty="" total={u.questions} bars={u.people.map((p, i) => ({ key: `${i}`, name: p.name, value: p.questions, text: p.questions === 1 ? "1 pergunta" : `${p.questions} perguntas`, note: usd(p.cost) }))} /></div>
            <p className="mt-4 text-xs text-neutral-600">{u.failed > 0 && (u.failed === 1 ? "1 pergunta falhou e não gastou do limite. " : `${u.failed} perguntas falharam e não gastaram do limite. `)}O valor oficial é o da fatura da Anthropic. O texto das conversas só aparece para quem perguntou.</p>
          </>
        )}
      </Card>
    </div>
  );
}
