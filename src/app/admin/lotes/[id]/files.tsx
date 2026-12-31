"use client";

import { useRef, useState, useTransition } from "react";
import { FileText, ImagePlus, Trash2, Upload } from "lucide-react";
import { Button, Card } from "@/components/ui";
import { Toast, type Notice } from "@/components/ui/toast";
import type { ActionState } from "@/lib/actions/result";
import { shrinkPhoto } from "@/lib/shrink-photo";
import { addLotFileAction, removeLotFileAction } from "../actions";
import { MAX_FILES } from "../limits";

export type LotFile = { id: string; kind: "photo" | "document"; name: string; url: string | null };

/** Fotos e comprovações do lote. Ficam em área privada: os links valem por uma hora. */
export function LotFiles({ lotId, files, canWrite, own }: { lotId: string; files: LotFile[]; canWrite: boolean; /** área do fornecedor: só fotos, e remove apenas as que ele enviou */ own?: { ids: string[]; add: typeof addLotFileAction; remove: typeof removeLotFileAction; hint: string } }) {
  const photoInput = useRef<HTMLInputElement>(null), docInput = useRef<HTMLInputElement>(null);
  const [asking, setAsking] = useState("");
  const [busy, setBusy] = useState("");
  const [notice, setNotice] = useState<Notice | null>(null);
  const [pending, start] = useTransition();
  const send = own?.add ?? addLotFileAction, erase = own?.remove ?? removeLotFileAction;
  const photos = files.filter((f) => f.kind === "photo"), docs = files.filter((f) => f.kind === "document");
  const say = (text: string, error = false) => setNotice({ key: Date.now(), text, error });

  function add(kind: LotFile["kind"], chosen: File[]) {
    const have = kind === "photo" ? photos.length : docs.length, list = chosen.slice(0, MAX_FILES[kind] - have);
    if (!list.length) return;
    start(async () => {
      let sent = 0, problem = "";
      for (const [i, file] of list.entries()) {
        setBusy(list.length === 1 ? "Enviando…" : `Enviando ${i + 1} de ${list.length}…`);
        const data = new FormData();
        data.set("lot_id", lotId); data.set("kind", kind);
        if (kind === "photo") {
          try {
            const bitmap = await createImageBitmap(file);
            data.set("file", await shrinkPhoto(bitmap, 1600, 1_400_000), "foto.jpg");
            bitmap.close();
          } catch { problem = `Não foi possível ler “${file.name}”. Use foto JPG ou PNG.`; continue; }
        } else {
          if (file.size > 4_194_304) { problem = `“${file.name}” passa de 4 MB.`; continue; }
          data.set("file", file);
        }
        const result = await send(data).catch((): ActionState => ({ error: "Sem conexão. Tente enviar de novo." }));
        if (result.error) problem = result.error; else sent++;
      }
      start(() => { setBusy(""); if (problem) say(problem, true); else say(sent === 1 ? "Arquivo guardado." : `${sent} arquivos guardados.`); });
    });
  }
  function remove(id: string) {
    start(async () => {
      const result = await erase(id).catch((): ActionState => ({ error: "Sem conexão. Nada foi removido." }));
      start(() => { setAsking(""); say(result.error ?? result.message!, Boolean(result.error)); });
    });
  }
  const RemoveBar = ({ f }: { f: LotFile }) => (
    <div className="animate-enter flex flex-wrap items-center gap-2 text-sm text-neutral-700">
      <span className="mr-auto">Remover {f.kind === "photo" ? "esta foto" : "este documento"}?</span>
      <Button size="sm" variant="danger" disabled={pending} onClick={() => remove(f.id)}>{pending ? "Removendo…" : "Remover"}</Button>
      <Button size="sm" variant="ghost" onClick={() => setAsking("")}>Cancelar</Button>
    </div>
  );
  const asked = photos.find((p) => p.id === asking);

  return (
    <Card className="p-5">
      <div className="flex items-center justify-between gap-3">
        <h2 className="font-semibold text-navy-950">{own ? "Fotos" : "Fotos e comprovações"}</h2>
        <span role="status" className="text-sm text-neutral-600">{busy}</span>
      </div>
      {canWrite && <>
        <input ref={photoInput} type="file" accept="image/*" multiple className="hidden" aria-label="Escolher fotos" tabIndex={-1} onChange={(e) => { add("photo", [...(e.target.files ?? [])]); e.target.value = ""; }} />
        <input ref={docInput} type="file" accept="application/pdf" multiple className="hidden" aria-label="Escolher documentos" tabIndex={-1} onChange={(e) => { add("document", [...(e.target.files ?? [])]); e.target.value = ""; }} />
      </>}
      {photos.length > 0 && (
        <ul className="mt-3 grid grid-cols-3 gap-2 sm:grid-cols-4">
          {photos.map((p, i) => (
            <li key={p.id} className="animate-pop relative aspect-square overflow-hidden rounded-xl bg-neutral-100">
              {p.url ? <a href={p.url} target="_blank" rel="noopener noreferrer" aria-label={`Abrir foto ${i + 1}`}><img src={p.url} alt={`Foto ${i + 1} do lote`} loading="lazy" decoding="async" className="h-full w-full object-cover" /></a>
                : <span className="grid h-full place-items-center p-2 text-center text-xs text-neutral-600">Foto indisponível</span>}
              {canWrite && (!own || own.ids.includes(p.id)) && <button type="button" disabled={pending} onClick={() => setAsking(p.id)} aria-label={`Remover foto ${i + 1}`} className="absolute right-1 top-1 grid h-9 w-9 place-items-center rounded-lg bg-white/90 text-neutral-800 shadow-sm hover:bg-white"><Trash2 aria-hidden className="h-4 w-4" /></button>}
            </li>
          ))}
        </ul>
      )}
      {asked && <div className="mt-3"><RemoveBar f={asked} /></div>}
      {docs.length > 0 && (
        <ul className="mt-3 divide-y divide-neutral-100 border-t border-neutral-100 text-sm">
          {docs.map((d) => (
            <li key={d.id} className="py-2">
              <div className="flex items-center gap-3">
                <FileText aria-hidden className="h-5 w-5 shrink-0 text-neutral-500" />
                {d.url ? <a href={d.url} target="_blank" rel="noopener noreferrer" className="min-w-0 flex-1 break-words font-medium text-navy-950 hover:underline">{d.name}</a> : <span className="min-w-0 flex-1 break-words text-neutral-600">{d.name} (indisponível)</span>}
                {canWrite && <button type="button" disabled={pending} onClick={() => setAsking(d.id)} aria-label={`Remover ${d.name}`} className="grid h-10 w-10 shrink-0 place-items-center rounded-lg text-neutral-600 hover:bg-neutral-100"><Trash2 aria-hidden className="h-4 w-4" /></button>}
              </div>
              {asking === d.id && <RemoveBar f={d} />}
            </li>
          ))}
        </ul>
      )}
      {!files.length && <p className="mt-2 text-sm text-neutral-600">{own ? own.hint : canWrite ? "Guarde fotos, nota fiscal ou relatório de estoque. Só a equipe vê." : "Nenhum arquivo guardado."}</p>}
      {canWrite && (
        <div className="mt-4 flex flex-wrap gap-2">
          {photos.length < MAX_FILES.photo && <Button size="sm" variant="outline" disabled={pending} onClick={() => photoInput.current!.click()}><ImagePlus aria-hidden className="h-4 w-4" /> Adicionar fotos</Button>}
          {!own && docs.length < MAX_FILES.document && <Button size="sm" variant="outline" disabled={pending} onClick={() => docInput.current!.click()}><Upload aria-hidden className="h-4 w-4" /> Adicionar PDF</Button>}
        </div>
      )}
      <Toast notice={notice} onClose={() => setNotice(null)} />
    </Card>
  );
}
