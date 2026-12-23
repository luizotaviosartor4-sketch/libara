import { ButtonLink, Card } from "@/components/ui";

export default function AdminNotFound() {
  return (
    <Card className="p-8 text-center">
      <h1 className="text-lg font-semibold text-navy-950">Registro não encontrado</h1>
      <p className="mx-auto mt-2 max-w-md text-sm text-neutral-600">Ele pode ter sido removido ou o endereço está incorreto.</p>
      <ButtonLink href="/admin" className="mt-5">Voltar ao Dashboard</ButtonLink>
    </Card>
  );
}
