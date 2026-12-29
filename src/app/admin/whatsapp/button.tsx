"use client";

import dynamic from "next/dynamic";
import { useState } from "react";
import type { ContactEntity } from "@/lib/crm/scripts";

// O painel só é baixado quando a pessoa toca no botão: as listas continuam leves.
const Conversation = dynamic(() => import("./conversation").then((m) => m.Conversation), { ssr: false });

/** Abre o painel do WhatsApp de um cadastro. */
export function WhatsAppButton({ entity, id, name, className, label, children }: { entity: ContactEntity; id: string; name: string; className?: string; label?: string; children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" aria-label={label} aria-haspopup="dialog" className={className} onClick={() => setOpen(true)}>{children}</button>
      {open && <Conversation entity={entity} id={id} name={name} onClose={() => setOpen(false)} />}
    </>
  );
}
