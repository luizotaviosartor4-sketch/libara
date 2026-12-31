"use client";

import { Button, Card } from "@/components/ui";

export default function SupplierError({ reset }: { error: Error; reset: () => void }) {
  return (
    <Card className="p-8 text-center">
      <h1 className="text-lg font-semibold text-navy-950">Não foi possível carregar</h1>
      <p className="mx-auto mt-2 max-w-md text-sm text-neutral-600">Verifique sua conexão e tente de novo.</p>
      <Button className="mt-5" onClick={reset}>Tentar novamente</Button>
    </Card>
  );
}
