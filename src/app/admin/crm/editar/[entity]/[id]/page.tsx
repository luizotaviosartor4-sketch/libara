import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Card } from "@/components/ui";
import { EntityForm } from "@/components/crm/entity-form";
import { DeleteButton } from "@/components/crm/forms";
import { PageHeader } from "@/components/crm/ui";
import { can, requireStaff } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { DEFAULTS, ENTITIES, isEntityKey, type EntityDef } from "@/lib/crm/entities";
import { loadRefOptions } from "@/lib/crm/server";
import { toFormValue } from "@/lib/crm/format";

export const metadata: Metadata = { title: "CRM — cadastro" };

export default async function EditEntityPage({
  params, searchParams,
}: {
  params: Promise<{ entity: string; id: string }>;
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const { entity, id } = await params;
  const sp = await searchParams;
  if (!isEntityKey(entity)) notFound();
  const def: EntityDef = ENTITIES[entity];
  const session = await requireStaff(def.writePermission);
  const isNew = id === "novo";
  if (!isNew && !/^[0-9a-f-]{36}$/i.test(id)) notFound();

  let row: Record<string, unknown> = {};
  if (!isNew) {
    const supabase = await createClient();
    const { data } = await supabase.from(def.table).select("*").eq("id", id).maybeSingle();
    if (!data) notFound();
    row = data;
  } else {
    row = { ...(DEFAULTS[entity] ?? {}) };
    for (const key of def.prefill ?? []) if (sp[key]) row[key] = sp[key];
  }

  const initial: Record<string, string> = {};
  for (const f of def.fields) initial[f.name] = toFormValue(f, row[f.name]);

  const refs = await loadRefOptions(def.fields);
  const cancelHref = sp.voltar?.startsWith("/admin/crm") ? sp.voltar : def.backTo(isNew ? { company_id: sp.company_id } : row);
  const isDemo = Boolean(row.is_demo);

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <PageHeader
        title={isNew ? `Novo cadastro: ${def.singular}` : `Editar ${def.singular}`}
        description={isDemo ? "Este é um registro de demonstração." : "Campos com * são obrigatórios. Tudo o que você salvar fica no histórico de alterações."}
        actions={!isNew && can(session, def.deletePermission)
          ? <DeleteButton entity={entity} id={id} back={def.backTo({ ...row, id: undefined })} what={`este(a) ${def.singular}`} />
          : undefined}
      />
      <Card className="p-5 sm:p-6">
        <EntityForm entity={entity} id={isNew ? null : id} initial={initial} refs={refs} cancelHref={cancelHref} />
      </Card>
    </div>
  );
}
