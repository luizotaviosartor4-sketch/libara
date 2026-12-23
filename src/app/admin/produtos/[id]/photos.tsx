"use client";

import { useRef, useState, useTransition } from "react";
import { ImagePlus, Star, Trash2 } from "lucide-react";
import { Button, Card } from "@/components/ui";
import { Toast, type Notice } from "@/components/ui/toast";
import type { ActionState } from "@/lib/actions/result";
import { MAX_PHOTOS, photoUrl } from "@/lib/products";
import { cn } from "@/lib/utils/format";
import { addPhotoAction, photoAction } from "../actions";

export type Photo = { id: string; path: string };

/** Reduz a foto no próprio aparelho: envio rápido, menos dados e sem a localização gravada pela câmera. */
async function shrink(bitmap: ImageBitmap, side: number, max: number): Promise<Blob> {
  const scale = Math.min(1, side / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#fff"; // JPEG não tem transparência
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  for (const quality of [0.84, 0.7, 0.55, 0.4]) {
    const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, "image/jpeg", quality));
    if (blob && blob.size <= max) return blob;
  }
  throw new Error("grande");
}

export function Photos({ productId, name, photos, canWrite }: { productId: string; name: string; photos: Photo[]; canWrite: boolean }) {
  const input = useRef<HTMLInputElement>(null);
  const strip = useRef<HTMLDivElement>(null);
  const [shown, setShown] = useState(0);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [asking, setAsking] = useState("");
  const [notice, setNotice] = useState<Notice | null>(null);
  const [pending, start] = useTransition();
  const at = Math.min(shown, Math.max(0, photos.length - 1));
  const current = photos[at];
  const free = MAX_PHOTOS - photos.length;
  const say = (text: string, error = false) => setNotice({ key: Date.now(), text, error });
  const go = (i: number) => strip.current?.scrollTo({ left: i * strip.current.clientWidth, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" });

  function add(files: File[]) {
    if (!files.length) return;
    const chosen = files.slice(0, free);
    setProgress({ done: 0, total: chosen.length });
    start(async () => {
      let sent = 0, problem = "";
      // Uma por vez: a ordem escolhida é mantida e a internet do celular não é disputada.
      for (const [i, file] of chosen.entries()) {
        try {
          const bitmap = await createImageBitmap(file);
          const [full, small] = await Promise.all([shrink(bitmap, 1600, 1_400_000), shrink(bitmap, 480, 180_000)]);
          bitmap.close();
          const data = new FormData();
          data.set("product_id", productId);
          data.set("full", full, "foto.jpg");
          data.set("small", small, "foto-p.jpg");
          const result = await addPhotoAction(data).catch((): ActionState => ({ error: "Sem conexão. Tente enviar de novo." }));
          if (result.error) problem = result.error; else sent++;
        } catch {
          problem = `Não foi possível ler “${file.name}”. Use foto JPG ou PNG.`;
        }
        setProgress({ done: i + 1, total: chosen.length });
      }
      start(() => {
        setProgress(null);
        if (problem) say(problem, true);
        else say(files.length > chosen.length ? `Entraram ${sent}. O limite é de ${MAX_PHOTOS} fotos.` : sent === 1 ? "Foto adicionada." : `${sent} fotos adicionadas.`);
      });
    });
  }
  function change(op: "cover" | "remove") {
    if (!current) return;
    start(async () => {
      const result = await photoAction(current.id, op).catch((): ActionState => ({ error: "Sem conexão. Nada foi alterado." }));
      start(() => {
        setAsking("");
        if (result.error) return say(result.error, true);
        setShown(0); strip.current?.scrollTo({ left: 0, behavior: "instant" });
        say(result.message!);
      });
    });
  }

  return (
    <Card className="overflow-hidden">
      {canWrite && (
        <input ref={input} type="file" accept="image/*" multiple className="hidden" aria-label="Escolher fotos" tabIndex={-1}
          onChange={(e) => { add([...(e.target.files ?? [])]); e.target.value = ""; }} />
      )}
      <div className="relative aspect-square bg-neutral-100">
        {photos.length ? (
          <div ref={strip} tabIndex={0} role="group" aria-label={`Fotos de ${name}`} onScroll={(e) => { const i = Math.round(e.currentTarget.scrollLeft / e.currentTarget.clientWidth); if (i !== shown) { setShown(i); setAsking(""); } }}
            className="flex h-full snap-x snap-mandatory overflow-x-auto overscroll-x-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {photos.map((p, i) => <img key={p.id} src={photoUrl(p.path)} alt={`${name}, foto ${i + 1} de ${photos.length}`} loading={i ? "lazy" : "eager"} decoding="async" className="h-full w-full shrink-0 snap-center bg-white object-contain" />)}
          </div>
        ) : canWrite ? (
          <button type="button" disabled={pending} onClick={() => input.current!.click()} className="group grid h-full w-full place-content-center justify-items-center gap-3 p-6 text-center transition hover:bg-accent-50">
            <span className="grid h-16 w-16 place-items-center rounded-2xl bg-white text-navy-950 shadow-card transition duration-300 group-hover:-translate-y-1"><ImagePlus aria-hidden className="h-7 w-7" /></span>
            <span className="font-semibold text-navy-950">Adicionar fotos</span>
            <span className="text-sm text-neutral-600">Da galeria ou da câmera, até {MAX_PHOTOS}</span>
          </button>
        ) : <p className="grid h-full place-content-center text-sm text-neutral-600">Sem fotos</p>}
        {photos.length > 1 && <span aria-hidden className="absolute bottom-3 right-3 rounded-full bg-navy-950/75 px-2.5 py-1 text-xs font-medium tabular-nums text-white">{at + 1} / {photos.length}</span>}
        {progress && (
          <div role="status" className="animate-enter absolute inset-0 grid place-content-center gap-3 bg-white/85 text-center text-sm font-medium text-navy-950">
            {progress.total === 1 ? "Enviando foto…" : `Enviando ${Math.min(progress.done + 1, progress.total)} de ${progress.total}…`}
            <span aria-hidden className="block h-2 w-44 overflow-hidden rounded-r bg-neutral-200"><span className="block h-full rounded-r bg-chart transition-[width] duration-500" style={{ width: `${((progress.done + 0.5) / progress.total) * 100}%` }} /></span>
          </div>
        )}
      </div>
      {photos.length > 0 && (photos.length > 1 || canWrite) && (
        <div className="space-y-3 p-4">
          <div className="flex gap-2 overflow-x-auto p-1 [scrollbar-width:none]">
            {photos.length > 1 && photos.map((p, i) => (
              <button key={p.id} type="button" onClick={() => go(i)} aria-label={`Ver foto ${i + 1}`} aria-current={i === at || undefined}
                className={cn("animate-pop h-14 w-14 shrink-0 overflow-hidden rounded-xl ring-2 transition", i === at ? "ring-accent-600" : "ring-transparent opacity-70 hover:opacity-100")}>
                <img src={photoUrl(p.path, true)} alt="" className="h-full w-full object-cover" />
              </button>
            ))}
            {canWrite && free > 0 && (
              <button type="button" disabled={pending} onClick={() => input.current!.click()} aria-label="Adicionar fotos" className="grid h-14 w-14 shrink-0 place-items-center rounded-xl border border-dashed border-neutral-400 text-neutral-700 transition hover:border-accent-600 hover:bg-accent-50 active:scale-95"><ImagePlus aria-hidden className="h-5 w-5" /></button>
            )}
          </div>
          {canWrite && current && (asking === current.id ? (
            <div className="animate-enter flex flex-wrap items-center gap-2 text-sm text-neutral-700">
              <span className="mr-auto">Remover esta foto?</span>
              <Button size="sm" variant="danger" disabled={pending} onClick={() => change("remove")}>{pending ? "Removendo…" : "Remover"}</Button>
              <Button size="sm" variant="ghost" onClick={() => setAsking("")}>Cancelar</Button>
            </div>
          ) : (
            <div className="flex flex-wrap gap-2">
              {at > 0 && <Button size="sm" variant="outline" disabled={pending} onClick={() => change("cover")}><Star aria-hidden className="h-4 w-4" /> Usar como capa</Button>}
              <Button size="sm" variant="ghost" disabled={pending} onClick={() => setAsking(current.id)}><Trash2 aria-hidden className="h-4 w-4" /> Remover foto</Button>
            </div>
          ))}
        </div>
      )}
      <Toast notice={notice} onClose={() => setNotice(null)} />
    </Card>
  );
}
