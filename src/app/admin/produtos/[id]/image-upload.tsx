"use client";

import { useActionState, useEffect, useRef } from "react";
import { Upload } from "lucide-react";
import { FormMessage, type ActionState } from "@/components/admin";
import { SubmitButton } from "@/components/admin/submit-button";
import { Input } from "@/components/ui";
import { uploadImagesAction } from "../actions";

export function ImageUpload({ productId }: { productId: string }) {
  const [state, action] = useActionState<ActionState, FormData>(uploadImagesAction, {});
  const formRef = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state.ok) formRef.current?.reset();
  }, [state]);

  return (
    <form ref={formRef} action={action} className="flex flex-wrap items-end gap-3 border-t border-neutral-100 pt-4">
      <input type="hidden" name="product_id" value={productId} />
      <label className="block">
        <span className="mb-1.5 block text-sm font-medium text-neutral-700">Adicionar fotos</span>
        <input type="file" name="images" accept="image/jpeg,image/png,image/webp" multiple required
          className="block text-sm text-neutral-600 file:mr-3 file:rounded-lg file:border-0 file:bg-neutral-100 file:px-3 file:py-2 file:text-sm file:font-medium hover:file:bg-neutral-200" />
      </label>
      <Input name="alt" placeholder="Descrição da foto (acessibilidade)" className="max-w-xs" maxLength={200} aria-label="Descrição da foto" />
      <SubmitButton variant="secondary" pendingText="Enviando…"><Upload className="h-4 w-4" /> Enviar</SubmitButton>
      <FormMessage state={state} />
    </form>
  );
}
