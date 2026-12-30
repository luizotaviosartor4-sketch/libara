import type { Metadata } from "next";
import Link from "next/link";
import { Boxes, Bell, Building2, CalendarClock, CheckCheck, HandCoins, Handshake, ListChecks, PackageX, Target, Trophy, Truck, type LucideIcon } from "lucide-react";
import { Button, Card } from "@/components/ui";
import { PageHeader } from "@/components/ui/page-header";
import { requireStaff } from "@/lib/auth/session";
import { safeNextPath } from "@/lib/auth/permissions";
import { createClient } from "@/lib/supabase/server";
import { cn, formatDateTime } from "@/lib/utils/format";
import { markReadAction } from "./actions";

export const metadata: Metadata = { title: "Notificações" };

/** O começo do tipo do aviso ("order.confirmed") diz de que área ele é. */
const ICONS: Record<string, LucideIcon> = {
  lead: Target, customer: Building2, order: Truck, proposal: Handshake, stock: PackageX, task: ListChecks, goal: Trophy, reminder: CalendarClock, lot: Boxes, offer: HandCoins,
};

export default async function NotificationsPage() {
  await requireStaff();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("notifications").select("id, type, title, body, link, read_at, created_at")
    .order("created_at", { ascending: false }).limit(50);
  if (error) throw new Error(error.message);
  const unread = data.filter((n) => !n.read_at).length;

  return (
    <div className="space-y-5">
      <PageHeader title="Notificações" description={unread ? `${unread} ${unread === 1 ? "aviso novo" : "avisos novos"} para você.` : "Tudo lido por aqui."}>
        {unread > 0 && (
          <form action={markReadAction}><Button variant="outlineInverted"><CheckCheck aria-hidden className="h-4 w-4" />Marcar todas como lidas</Button></form>
        )}
      </PageHeader>
      {!data.length ? (
        <Card className="overflow-hidden px-6 pb-10 pt-9 text-center">
          <span aria-hidden className="brand-surface animate-pop relative mx-auto grid h-24 w-24 place-items-center rounded-[1.75rem]">
            <Bell className="animate-bell h-11 w-11 origin-top text-white" strokeWidth={1.5} />
            <span className="animate-dot-drop absolute -right-1.5 -top-1.5 h-6 w-6 rounded-[24%] bg-accent-500 ring-4 ring-white" />
          </span>
          <h2 className="mt-6 text-lg font-semibold text-navy-950">Nenhum aviso por enquanto</h2>
          <p className="mx-auto mt-1.5 max-w-sm text-sm leading-relaxed text-neutral-600">Lembretes do dia, novos cadastros, alertas de estoque e tarefas aparecem aqui.</p>
        </Card>
      ) : (
        <ul className="stagger-list space-y-3">
          {data.map((n) => {
            const Icon = ICONS[n.type.split(".")[0]!] ?? Bell;
            return (
              <li key={n.id} className={cn("relative flex items-start gap-3.5 rounded-2xl border p-4 transition duration-300", n.read_at ? "border-neutral-200/80 bg-white/60" : "border-neutral-200/80 bg-white shadow-card", n.link && "hover:shadow-lg active:scale-[0.98]")}>
                <span aria-hidden className={cn("relative grid h-10 w-10 shrink-0 place-items-center rounded-xl", n.read_at ? "bg-neutral-100 text-neutral-500" : "bg-navy-950 text-white")}>
                  <Icon className="h-[1.125rem] w-[1.125rem]" />
                  {!n.read_at && <span className="animate-pop absolute -right-1 -top-1 h-3 w-3 rounded-[24%] bg-accent-500 ring-2 ring-white" />}
                </span>
                <div className="min-w-0 flex-1 text-sm">
                  <p className={cn("break-words", n.read_at ? "text-neutral-700" : "font-semibold text-navy-950")}>
                    {/* O link cobre o cartão inteiro; o botão fica por cima. */}
                    {n.link ? <Link href={safeNextPath(n.link, "/admin")} className="after:absolute after:inset-0 after:rounded-2xl">{n.title}</Link> : n.title}
                    {!n.read_at && <span className="sr-only"> (não lida)</span>}
                  </p>
                  {n.body && <p className="mt-0.5 break-words text-neutral-600">{n.body}</p>}
                  <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2">
                    <p className="text-xs text-neutral-600">{formatDateTime(n.created_at)}</p>
                    {!n.read_at && (
                      <form action={markReadAction} className="relative">
                        <input type="hidden" name="id" value={n.id} />
                        <Button variant="ghost" size="sm" className="-my-1 -mr-2">Marcar lida</Button>
                      </form>
                    )}
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
