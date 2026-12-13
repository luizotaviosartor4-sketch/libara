import { Card } from "@/components/ui";
import { createClient } from "@/lib/supabase/server";
import { ENTITIES } from "@/lib/crm/entities";
import { formatDateTime } from "@/lib/utils/format";

type Row = { created_at: string; action: string; actor_name: string; old_data: Record<string, unknown> | null; new_data: Record<string, unknown> | null };

const IGNORE = new Set(["updated_at", "created_at", "region", "total_value", "potential_score", "stage_changed_at", "last_contact_at", "created_by"]);
const ACTION: Record<string, string> = { insert: "criou", update: "alterou", delete: "excluiu", INSERT: "criou", UPDATE: "alterou", DELETE: "excluiu" };

function show(v: unknown): string {
  if (v === null || v === undefined || v === "") return "vazio";
  if (Array.isArray(v)) return v.length ? v.join(", ") : "vazio";
  if (typeof v === "boolean") return v ? "sim" : "não";
  const s = String(v);
  return s.length > 80 ? `${s.slice(0, 80)}…` : s;
}

/** Histórico de alterações de um registro, lido da trilha de auditoria imutável do banco. */
export async function History({ table, id }: { table: string; id: string }) {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("crm_record_history", { p_entity: table, p_id: id });
  if (error) return <p className="text-sm text-neutral-500">Histórico indisponível para o seu perfil.</p>;
  const rows = (data ?? []) as Row[];
  const def = Object.values(ENTITIES).find((e) => e.table === table);
  const labelOf = (k: string) => def?.fields.find((f) => f.name === k)?.label ?? k;

  if (!rows.length) return <p className="text-sm text-neutral-500">Sem alterações registradas.</p>;
  return (
    <Card className="divide-y divide-neutral-100">
      {rows.slice(0, 30).map((r, i) => {
        const changes = r.action.toLowerCase() === "update" && r.old_data && r.new_data
          ? Object.keys(r.new_data).filter((k) => !IGNORE.has(k) && JSON.stringify(r.old_data![k]) !== JSON.stringify(r.new_data![k]))
          : [];
        return (
          <div key={i} className="p-3 text-sm">
            <p className="text-neutral-800"><span className="font-medium">{r.actor_name}</span> {ACTION[r.action] ?? r.action} · <span className="text-neutral-500">{formatDateTime(r.created_at)}</span></p>
            {changes.length > 0 && (
              <ul className="mt-1 space-y-0.5 text-xs text-neutral-600">
                {changes.slice(0, 8).map((k) => (
                  <li key={k}><span className="font-medium">{labelOf(k)}</span>: {show(r.old_data![k])} → {show(r.new_data![k])}</li>
                ))}
              </ul>
            )}
          </div>
        );
      })}
    </Card>
  );
}
