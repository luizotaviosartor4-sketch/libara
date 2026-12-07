import { ShieldAlert } from "lucide-react";
import { ButtonLink, Card } from "@/components/ui";

export default function NoPermissionPage() {
  return (
    <Card className="mx-auto mt-10 max-w-md p-8 text-center">
      <ShieldAlert className="mx-auto h-10 w-10 text-amber-500" />
      <h1 className="mt-4 text-lg font-semibold text-navy-950">Acesso não autorizado</h1>
      <p className="mt-2 text-sm text-neutral-600">
        Seu perfil não tem permissão para esta área. Se precisar, solicite ao administrador.
      </p>
      <ButtonLink href="/admin" variant="outline" className="mt-6">Voltar</ButtonLink>
    </Card>
  );
}
