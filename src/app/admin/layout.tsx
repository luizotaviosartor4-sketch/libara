import type { Metadata } from "next";
import { AdminShell } from "@/components/layout/admin-shell";
import { requireStaff } from "@/lib/auth/session";
import { STAFF_ROLE_LABEL, visibleNav } from "@/lib/auth/permissions";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = {
  title: { default: "LIBARA OS", template: "%s · LIBARA OS" },
  robots: { index: false, follow: false },
};

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const supabase = await createClient();
  const [session, { count }] = await Promise.all([
    requireStaff(),
    supabase.from("notifications").select("id", { count: "exact", head: true }).is("read_at", null),
  ]);

  return (
    <AdminShell
      items={visibleNav(session.permissions)}
      user={{
        name: session.profile.full_name || session.email,
        role: session.profile.staff_role ? STAFF_ROLE_LABEL[session.profile.staff_role] : "",
      }}
      unread={count ?? 0}
    >
      {children}
    </AdminShell>
  );
}
