"use client";

import { useFormStatus } from "react-dom";
import { Button } from "@/components/ui";

export function SubmitButton({ children, pendingText = "Salvando…", ...props }: React.ComponentProps<typeof Button> & { pendingText?: string }) {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" disabled={pending || props.disabled} {...props}>
      {pending ? pendingText : children}
    </Button>
  );
}

/** Botão que pede confirmação antes de enviar (ex.: excluir). */
export function ConfirmButton({ message, children, ...props }: React.ComponentProps<typeof Button> & { message: string }) {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" disabled={pending} onClick={(e) => { if (!confirm(message)) e.preventDefault(); }} {...props}>
      {children}
    </Button>
  );
}
