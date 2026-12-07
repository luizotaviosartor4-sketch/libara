import { SignOutButton } from "@/components/layout/user-menu";
import { Card, Logo } from "@/components/ui";

export default function SuspendedPage() {
  return (
    <div className="flex min-h-dvh items-center justify-center p-6">
      <Card className="max-w-md p-8 text-center">
        <Logo className="justify-center" />
        <h1 className="mt-6 text-lg font-semibold text-navy-950">Acesso desativado</h1>
        <p className="mt-2 text-sm text-neutral-600">Seu usuário está desativado. Fale com o administrador da LIBARA.</p>
        <div className="mt-6 flex justify-center"><SignOutButton /></div>
      </Card>
    </div>
  );
}
