"use client";

import { useState } from "react";
import { productImageUrlClient } from "@/lib/image-url";
import { cn } from "@/lib/utils/format";
import { ImageOff } from "lucide-react";

export function ProductGallery({ images, name }: { images: { id: string; storage_path: string; alt: string | null }[]; name: string }) {
  const [i, setI] = useState(0);
  const current = images[i];
  return (
    <div>
      <div className="flex aspect-square items-center justify-center overflow-hidden rounded-2xl border border-neutral-200 bg-white">
        {current ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={productImageUrlClient(current.storage_path)} alt={current.alt || name} className="h-full w-full object-contain p-6" />
        ) : (
          <div className="flex flex-col items-center gap-2 text-neutral-300"><ImageOff className="h-12 w-12" /><span className="text-sm">Sem foto</span></div>
        )}
      </div>
      {images.length > 1 && (
        <ul className="mt-3 flex gap-2 overflow-x-auto">
          {images.map((img, idx) => (
            <li key={img.id}>
              <button type="button" onClick={() => setI(idx)} aria-label={`Foto ${idx + 1}`} aria-current={idx === i}
                className={cn("h-20 w-20 overflow-hidden rounded-lg border-2 bg-white", idx === i ? "border-accent-500" : "border-neutral-200 hover:border-neutral-300")}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={productImageUrlClient(img.storage_path)} alt="" className="h-full w-full object-contain p-1" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
