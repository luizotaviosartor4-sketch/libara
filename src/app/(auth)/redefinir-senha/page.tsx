import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { HOME } from "@/lib/auth/permissions";
import { getSession } from "@/lib/auth/session";
import { PasswordForms } from "../password-forms";

export const metadata: Metadata = { title: "Nova senha" };

export default async function ResetPasswordPage() {
  // A sessão temporária vem do link de recuperação (trocado em /auth/callback).
  const session = await getSession();
  if (!session) redirect("/recuperar-senha");
  return (
    <div>
      <h1 className="text-2xl font-semibold tracking-tight text-navy-950">Criar nova senha</h1>
      <PasswordForms mode="update" home={HOME[session.profile.kind]} />
    </div>
  );
}
