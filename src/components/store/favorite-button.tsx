"use client";

import { useState, useTransition } from "react";
import { Heart } from "lucide-react";
import { toggleFavoriteAction } from "@/app/(loja)/actions";
import { cn } from "@/lib/utils/format";

export function FavoriteButton({ productId, initial, compact }: { productId: string; initial: boolean; compact?: boolean }) {
  const [pending, start] = useTransition();
  const [fav, setFav] = useState(initial);

  function toggle() {
    const next = !fav;
    setFav(next); // resposta imediata; desfaz se o servidor recusar
    start(async () => {
      const res = await toggleFavoriteAction(productId, next);
      if (!res.ok) setFav(!next);
    });
  }

  const label = fav ? "Remover dos favoritos" : "Adicionar aos favoritos";
  return (
    <button
      type="button"
      onClick={toggle}
      disabled={pending}
      aria-pressed={fav}
      aria-label={label}
      title={label}
      className={cn(
        "inline-flex items-center justify-center gap-2 rounded-full transition-colors",
        compact ? "h-9 w-9 bg-white/90 shadow-sm hover:bg-white" : "h-10 rounded-lg border border-neutral-300 bg-white px-4 text-sm font-medium hover:bg-neutral-50",
      )}
    >
      <Heart className={cn("h-4 w-4", fav ? "fill-red-500 text-red-500" : "text-neutral-500")} />
      {!compact && (fav ? "Nos favoritos" : "Favoritar")}
    </button>
  );
}
