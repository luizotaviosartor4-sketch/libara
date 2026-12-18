import Link from "next/link";
import { Logo } from "@/components/ui";
import { SignOutButton } from "@/components/layout/user-menu";
import { AccountNav } from "@/components/layout/account-nav";
import { requireCustomer } from "@/lib/auth/session";

export default async function AccountLayout({ children }: { children: React.ReactNode }) {
  const session = await requireCustomer();
  return (
    <div className="min-h-dvh">
      <header className="sticky top-0 z-20 border-b border-neutral-200 bg-white/85 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
          <Link href="/"><Logo /></Link>
          <div className="flex items-center gap-3">
            <span className="hidden text-sm text-neutral-600 sm:block">
              {session.customer?.trade_name || session.customer?.legal_name}
            </span>
            <SignOutButton />
          </div>
        </div>
        <AccountNav />
      </header>
      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6 animate-fade-up">{children}</main>
    </div>
  );
}
