import type { Metadata } from "next";
import { ButtonLink, Card, FloatingSquares, StoreScene } from "@/components/ui";
import { SearchBox } from "@/components/ui/search-box";
import { can, requireStaff } from "@/lib/auth/session";
import type { Deal } from "@/lib/crm/pipeline";
import { createClient } from "@/lib/supabase/server";
import { formatBRL } from "@/lib/utils/format";
import { leadOptions } from "../aquisicao/options";
import { Board } from "./board";
import { FilterSelect } from "./filter-select";

export const metadata: Metadata = { title: "Funil comercial" };

const UUID = /^[0-9a-f-]{36}$/i;
const PER_STAGE = 100; // o banco limita a 100; os totais contam a etapa inteira

export default async function PipelinePage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const session = await requireStaff("crm.read");
  const sp = await searchParams;
  const one = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string).trim() : "");
  const id = (k: string) => (UUID.test(one(k)) ? one(k) : "");
  const owner = id("responsavel");
  const segment = id("segmento");
  const q = one("q").slice(0, 80);

  const supabase = await createClient();
  const [stages, board, options] = await Promise.all([
    supabase.from("pipeline_stages").select("id, code, name, is_won, is_lost").order("sort_order"),
    supabase.rpc("pipeline_board", {
      p_limit: PER_STAGE, ...(owner && { p_owner: owner }), ...(segment && { p_segment: segment }), ...(q && { p_search: q }),
    }),
    leadOptions({ owner, segment }),
  ]);
  const failed = stages.error ?? board.error;
  if (failed) throw new Error(failed.message);

  const totals: Record<string, { count: number; value: number }> = {};
  for (const row of board.data!) totals[row.stage_id] ??= { count: Number(row.stage_count), value: Number(row.stage_value) };
  const open = stages.data!.filter((s) => !s.is_won && !s.is_lost).map((s) => totals[s.id]).filter((t) => t !== undefined);
  const openCount = open.reduce((n, t) => n + t.count, 0);
  const openValue = open.reduce((n, t) => n + t.value, 0);
  const filtered = Boolean(owner || segment || q);
  const params = { ...(owner && { responsavel: owner }), ...(segment && { segmento: segment }) };

  return (
    <div className="space-y-5">
      <section className="brand-surface relative overflow-hidden rounded-3xl p-6 text-white shadow-card sm:p-8">
        <FloatingSquares />
        <div className="stagger-list relative">
          <h1 className="text-3xl font-bold leading-tight sm:text-4xl">Funil comercial</h1>
          <p className="mt-1.5 text-sm text-navy-100">
            {openCount.toLocaleString("pt-BR")} {openCount === 1 ? "loja em aberto" : "lojas em aberto"}
            {openValue > 0 && <> · potencial de {formatBRL(openValue)} por mês</>}
          </p>
          <div className="mt-5 grid max-w-3xl grid-cols-2 gap-3 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)]">
            <div className="col-span-2 lg:col-span-1">
              <SearchBox path="/admin/funil" params={params} q={q} label="Buscar no funil" placeholder="Loja, contato ou cidade" />
            </div>
            <FilterSelect path="/admin/funil" name="responsavel" label="Responsável" all="Todos" value={owner} options={options.team} />
            <FilterSelect path="/admin/funil" name="segmento" label="Segmento" all="Todos" value={segment} options={options.segments} />
          </div>
        </div>
      </section>

      {board.data!.length ? (
        <Board
          stages={stages.data!} deals={board.data! as Deal[]} totals={totals} limit={PER_STAGE}
          canWrite={can(session, "crm.write")} canConvert={can(session, "crm.write") && can(session, "customers.write")}
        />
      ) : (
        <Card className="overflow-hidden px-6 pb-9 pt-7 text-center">
          <StoreScene className="mx-auto w-52" />
          <h2 className="mt-4 text-lg font-semibold text-navy-950">{filtered ? "Nenhuma loja com esses filtros" : "Seu funil começa com o primeiro lead"}</h2>
          <p className="mx-auto mt-1.5 max-w-sm text-sm leading-relaxed text-neutral-600">
            {filtered ? "Mude a busca, o responsável ou o segmento." : "Cada loja cadastrada na Aquisição entra aqui sozinha, em “Lead identificado”."}
          </p>
          {filtered
            ? <ButtonLink href="/admin/funil" variant="outline" className="mt-5">Limpar filtros</ButtonLink>
            : can(session, "crm.write") && <ButtonLink href="/admin/aquisicao/novo" className="mt-5">Cadastrar primeiro lead</ButtonLink>}
        </Card>
      )}
    </div>
  );
}
