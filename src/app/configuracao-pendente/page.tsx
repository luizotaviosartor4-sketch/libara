import { redirect } from "next/navigation";
import { Card, Logo } from "@/components/ui";
import { isSupabaseConfigured } from "@/lib/env";

export default function SetupPendingPage() {
  if (isSupabaseConfigured()) redirect("/");
  return (
    <div className="flex min-h-dvh items-center justify-center p-6">
      <Card className="max-w-lg p-8">
        <Logo />
        <h1 className="mt-6 text-lg font-semibold text-navy-950">Configuração pendente</h1>
        <p className="mt-2 text-sm text-neutral-600">
          Defina as variáveis <code>NEXT_PUBLIC_SUPABASE_URL</code> e <code>NEXT_PUBLIC_SUPABASE_ANON_KEY</code> no
          arquivo <code>.env.local</code> (ou no provedor de hospedagem) e reinicie a aplicação. Veja o README.
        </p>
      </Card>
    </div>
  );
}
