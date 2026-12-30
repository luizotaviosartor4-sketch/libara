import type { Metadata } from "next";
import Link from "next/link";
import { Badge, ButtonLink, Card } from "@/components/ui";
import { PageHeader } from "@/components/ui/page-header";
import { SideBadge } from "@/components/ui/side";
import { AUDIENCES, type Audience } from "@/lib/acquisition";
import { can, requireStaff } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { formatDateTime } from "@/lib/utils/format";
import { Issues } from "../../sheet-import";
import { ErrorsButton, type LoggedIssue } from "./errors-button";

export const metadata: Metadata = { title: "Importações e exportações" };
const n = (v: number, one: string, many: string) => `${v.toLocaleString("pt-BR")} ${v === 1 ? one : many}`;

export default async function ImportRunsPage() {
  const session = await requireStaff("crm.read"), supabase = await createClient(), exportsOut = can(session, "crm.export");
  const [runs, exported, team] = await Promise.all([
    supabase.from("import_runs").select("id, audience, file_name, source, total, imported, issues, created_by, created_at").order("created_at", { ascending: false }).limit(50),
    exportsOut ? supabase.from("data_exports").select("id, audience, rows, reason, created_by, created_at").order("created_at", { ascending: false }).limit(50) : null,
    supabase.from("profiles").select("id, full_name, email").eq("kind", "staff"),
  ]);
  const failed = runs.error ?? exported?.error ?? team.error;
  if (failed) throw new Error(failed.message);
  const person = new Map(team.data!.map((p) => [p.id, p.full_name || String(p.email)]));
  return (
    <div className="space-y-6 lg:max-w-3xl">
      <Link href="/admin/aquisicao" className="back-link">Voltar para os leads</Link>
      <PageHeader title="Histórico de importações" description="O que entrou, o que ficou de fora e por quê." />
      {!runs.data!.length ? (
        <Card className="px-6 py-10 text-center"><h2 className="font-semibold text-navy-950">Nenhum arquivo importado</h2><p className="mt-1 text-sm text-neutral-600">Cada importação fica registrada aqui, com os erros de cada linha.</p>{can(session, "crm.write") && <ButtonLink href="/admin/aquisicao/importar" className="mt-5">Importar planilha</ButtonLink>}</Card>
      ) : (
        <ul className="stagger-list space-y-4">
          {runs.data!.map((r) => {
            const issues = r.issues as unknown as LoggedIssue[], of = (k: LoggedIssue["kind"]) => issues.filter((i) => i.kind === k);
            return (
              <li key={r.id}><Card className="p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0"><h2 className="break-words font-semibold text-navy-950">{r.file_name}</h2><p className="text-sm text-neutral-600">{formatDateTime(r.created_at)} · {person.get(r.created_by) ?? "Equipe"}</p></div>
                  <SideBadge side={r.audience as Audience}>{AUDIENCES[r.audience as Audience].label}</SideBadge>
                </div>
                <p className="mt-3 text-sm text-neutral-800"><strong className="font-semibold text-navy-950">{n(r.imported, "cadastrado", "cadastrados")}</strong> de {n(r.total, "linha", "linhas")}{r.source && `. Origem: ${r.source}`}.</p>
                <Issues title="Precisam de correção" items={of("problem")} />
                <Issues title="Repetidas" items={of("duplicate")} />
                <Issues title="Entraram com um aviso" items={of("warning")} />
                {issues.length > 0 && <div className="mt-4"><ErrorsButton issues={issues} file={r.file_name} /></div>}
              </Card></li>
            );
          })}
        </ul>
      )}
      {exported && (
        <Card className="p-5">
          <h2 className="font-semibold text-navy-950">Planilhas exportadas</h2>
          <p className="text-sm text-neutral-600">Quem baixou dados de contato e para quê.</p>
          {!exported.data!.length ? <p className="mt-3 text-sm text-neutral-600">Nenhuma até agora.</p> : (
            <ul className="mt-3 divide-y divide-neutral-100 border-t border-neutral-100 text-sm">
              {exported.data!.map((e) => <li key={e.id} className="py-3"><p className="font-medium text-neutral-900">{n(e.rows, "contato", "contatos")} · {AUDIENCES[e.audience as Audience].label}</p><p className="break-words text-neutral-700">{e.reason}</p><p className="text-xs text-neutral-600">{formatDateTime(e.created_at)} · {person.get(e.created_by) ?? "Equipe"}</p></li>)}
            </ul>
          )}
        </Card>
      )}
    </div>
  );
}
