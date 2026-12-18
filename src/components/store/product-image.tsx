import { ImageOff } from "lucide-react";
import { productImageUrl } from "@/lib/catalog";
import { cn } from "@/lib/utils/format";

/** Imagem do produto (Supabase Storage) com espaço reservado quando não há foto. */
export function ProductImage({ path, alt, className }: { path: string | null | undefined; alt: string; className?: string }) {
  const src = productImageUrl(path);
  if (!src) {
    return (
      <div className={cn("flex items-center justify-center bg-neutral-100 text-neutral-300", className)}>
        <ImageOff className="h-8 w-8" aria-hidden />
        <span className="sr-only">Sem foto</span>
      </div>
    );
  }
  // eslint-disable-next-line @next/next/no-img-element -- imagens públicas do Storage, já otimizadas no upload
  return <img src={src} alt={alt} loading="lazy" className={cn("object-contain bg-white", className)} />;
}
