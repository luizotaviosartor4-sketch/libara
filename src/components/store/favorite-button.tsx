"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { Heart } from "lucide-react";
import { setFavoriteAction } from "@/app/(loja)/loja/actions";
import { Toast, type Notice } from "@/components/ui/toast";
import type { ActionState } from "@/lib/actions/result";
import { cn } from "@/lib/utils/format";

/** Coração do produto. Muda na hora; se o servidor recusar, volta. */
export function FavoriteButton({ id, name, on, className }: { id: string; name: string; on: boolean; className?: string }) {
  const [shown, setShown] = useState(on);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [pending, start] = useTransition();
  const wanted = useRef(on);
  useEffect(() => { if (!pending) { setShown(on); wanted.current = on; } }, [on, pending]);
  const toggle = () => {
    const next = !wanted.current;
    wanted.current = next;
    setShown(next);
    start(async () => {
      const r = await setFavoriteAction(id, next).catch((): ActionState => ({ error: "Sem conexão. Tente de novo." }));
      if (r.error) start(() => { wanted.current = !next; setShown(!next); setNotice({ key: Date.now(), text: r.error!, error: true }); });
    });
  };
  return (
    <>
      <button type="button" aria-pressed={shown} aria-label={shown ? `Tirar ${name} dos favoritos` : `Guardar ${name} nos favoritos`} onClick={toggle}
        className={cn("grid h-11 w-11 place-items-center rounded-full text-navy-950 transition active:scale-75", className)}>
        <span aria-hidden className="grid h-9 w-9 place-items-center rounded-full bg-white/90 shadow-sm ring-1 ring-neutral-200/80">
          <Heart key={String(shown)} className={cn("h-[1.125rem] w-[1.125rem]", shown && "animate-pop fill-accent-600 text-accent-600")} />
        </span>
      </button>
      <Toast notice={notice} onClose={() => setNotice(null)} />
    </>
  );
}
