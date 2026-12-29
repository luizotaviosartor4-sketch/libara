import { redirect } from "next/navigation";
import { StoreShell } from "@/components/store/store-shell";
import { getSession } from "@/lib/auth/session";
import { isSupabaseConfigured } from "@/lib/env";
import { isBuyer, loadCart, storeIsOpen } from "@/lib/store-data";

/** Página inicial, loja e conta do lojista. */
export default async function StoreLayout({ children }: { children: React.ReactNode }) {
  if (!isSupabaseConfigured()) redirect("/configuracao-pendente");
  const session = await getSession();
  const [open, cart] = await Promise.all([storeIsOpen(), isBuyer(session) ? loadCart() : null]);
  const who = !session ? "visitor" : session.profile.kind === "staff" ? "staff" : "customer";
  return <StoreShell who={who} cart={{ count: cart?.items.length ?? 0, total: cart?.total ?? 0, min: cart?.min_order ?? 0 }} showStore={open || who === "staff"}>{children}</StoreShell>;
}
