import Link from "next/link";
import { Logo } from "@/components/ui";
import { SignOutButton } from "@/components/layout/user-menu";
import { AdminNav } from "@/components/layout/admin-nav";
import { requireStaff } from "@/lib/auth/session";
import { STAFF_ROLE_LABEL, visibleNav } from "@/lib/auth/permissions";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const session = await requireStaff();
  const nav = visibleNav(session.permissions).map(({ href, label, icon }) => ({ href, label, icon }));

  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[260px_1fr]">
      <aside className="border-b border-navy-900 bg-navy-950 text-navy-100 lg:sticky lg:top-0 lg:h-dvh lg:border-b-0">
        <div className="flex h-16 items-center justify-between px-5">
          <Link href="/admin"><Logo inverted /></Link>
        </div>
        <AdminNav items={nav} />
        <div className="hidden border-t border-navy-800 p-4 lg:block lg:absolute lg:bottom-0 lg:w-[260px]">
          <p className="truncate text-sm font-medium text-white">{session.profile.full_name || session.email}</p>
          <p className="text-xs text-navy-300">{session.profile.staff_role && STAFF_ROLE_LABEL[session.profile.staff_role]}</p>
          <SignOutButton className="mt-3 inline-flex items-center gap-2 rounded-lg px-2 py-1.5 text-sm text-navy-200 hover:bg-navy-800" />
        </div>
      </aside>
      <main className="min-w-0 px-4 py-6 sm:px-8 sm:py-8 animate-fade-up">{children}</main>
    </div>
  );
}
