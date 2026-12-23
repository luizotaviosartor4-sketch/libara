import type { Metadata } from "next";
import Link from "next/link";
import { Button, Card } from "@/components/ui";
import { PageHeader } from "@/components/ui/page-header";
import { requireStaff } from "@/lib/auth/session";
import { safeNextPath } from "@/lib/auth/permissions";
import { createClient } from "@/lib/supabase/server";
import { cn, formatDateTime } from "@/lib/utils/format";
import { markReadAction } from "./actions";

export const metadata: Metadata = { title: "Notificações" };

export default async function NotificationsPage() {
  await requireStaff();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("notifications").select("id, title, body, link, read_at, created_at")
    .order("created_at", { ascending: false }).limit(50);
  if (error) throw new Error(error.message);
  const hasUnread = data.some((n) => !n.read_at);

  return (
    <div className="space-y-6">
      <PageHeader title="Notificações" description="Os 50 avisos mais recentes do sistema para você.">
        {hasUnread && (
          <form action={markReadAction}><Button variant="outline" size="sm">Marcar todas como lidas</Button></form>
        )}
      </PageHeader>
      {!data.length ? (
        <Card className="p-10 text-center text-sm text-neutral-600">
          Nenhuma notificação. Lembretes do dia, novos cadastros, alertas e tarefas aparecem aqui.
        </Card>
      ) : (
        <Card>
          <ul className="divide-y divide-neutral-100">
            {data.map((n) => (
              <li key={n.id} className="flex items-start gap-3 px-5 py-4">
                <span aria-hidden className={cn("mt-1.5 h-2 w-2 shrink-0 rounded-full", n.read_at ? "bg-neutral-200" : "bg-accent-600")} />
                <div className="min-w-0 flex-1 text-sm">
                  <p className={cn(n.read_at ? "text-neutral-700" : "font-medium text-neutral-900")}>
                    {n.link
                      ? <Link href={safeNextPath(n.link, "/admin")} className="hover:underline">{n.title}</Link>
                      : n.title}
                    {!n.read_at && <span className="sr-only"> (não lida)</span>}
                  </p>
                  {n.body && <p className="mt-0.5 text-neutral-600">{n.body}</p>}
                  <p className="mt-1 text-xs text-neutral-500">{formatDateTime(n.created_at)}</p>
                </div>
                {!n.read_at && (
                  <form action={markReadAction}>
                    <input type="hidden" name="id" value={n.id} />
                    <Button variant="ghost" size="sm">Marcar lida</Button>
                  </form>
                )}
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  );
}
