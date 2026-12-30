"use client";

import { useState, useTransition } from "react";
import { KeyRound, MessageCircle, Package, Store, UserX } from "lucide-react";
import { Alert, Button, buttonClass, Card, Field, Input } from "@/components/ui";
import { Sheet } from "@/components/ui/sheet";
import { Toast, type Notice } from "@/components/ui/toast";
import type { ActionState } from "@/lib/actions/result";

export type AccessState = ActionState & { created?: { name: string; email: string; password: string; url: string } };
export type AccessActions = {
  create: (input: { owner: string; name: string; email: string }) => Promise<AccessState>;
  reset: (owner: string, user: string) => Promise<AccessState>;
  remove: (owner: string, user: string) => Promise<ActionState>;
};
const SIDE = {
  store: { icon: Store, title: "Acesso à loja", none: "Ninguém desta empresa entra na loja ainda.", closed: "Aprove o cadastro para liberar a loja a este cliente.", sheet: "Liberar a loja", ready: "Seu acesso à loja da LIBARA está pronto." },
  supplier: { icon: Package, title: "Acesso do fornecedor", none: "Libere o acesso para ele acompanhar os próprios lotes no app. Ele não vê quem comprou nem o preço da loja.", closed: "Reative o fornecedor para liberar o acesso.", sheet: "Liberar o fornecedor", ready: "Agora você acompanha os seus lotes no app da LIBARA." },
};

type Person = { id: string; name: string; email: string };
const offline = (): AccessState => ({ error: "Sem conexão. Nada foi alterado." });

/** Quem desta empresa entra no app, como lojista ou como fornecedor. A senha provisória aparece uma vez só. */
export function AccessCard({ side, owner, actions, people, contact, email, whatsapp, open }: { side: keyof typeof SIDE; owner: string; actions: AccessActions; people: Person[]; contact: string; email: string; whatsapp: string | null; open: boolean }) {
  const { icon: Icon, ...words } = SIDE[side];
  const [form, setForm] = useState<{ name: string; email: string } | null>(null);
  const [state, setState] = useState<AccessState>({});
  const [ready, setReady] = useState<NonNullable<AccessState["created"]> | null>(null);
  const [asking, setAsking] = useState("");
  const [notice, setNotice] = useState<Notice | null>(null);
  const [pending, start] = useTransition();
  const say = (text: string, error = false) => setNotice({ key: Date.now(), text, error });
  const run = (call: () => Promise<AccessState>, done: (r: AccessState) => void) => start(async () => { const r = await call().catch(offline); start(() => done(r)); });
  const message = ready && `Olá, ${ready.name.split(" ")[0]}! ${words.ready}\n\nEntre em ${ready.url}\nE-mail: ${ready.email}\nSenha provisória: ${ready.password}\n\nDepois de entrar, troque a senha em Conta.`;
  const small = "inline-flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-xs font-medium text-neutral-700 hover:bg-neutral-100 disabled:opacity-50";
  return (
    <Card className="p-5">
      <h2 className="flex items-center gap-2 font-semibold text-navy-950"><Icon aria-hidden className="h-[1.125rem] w-[1.125rem] text-accent-700" />{words.title}</h2>
      {people.length ? (
        <ul className="mt-2 divide-y divide-neutral-100">
          {people.map((p) => (
            <li key={p.id} className="animate-enter py-3 text-sm">
              <p className="break-words font-medium text-navy-950">{p.name || p.email}</p><p className="break-all text-neutral-600">{p.email}</p>
              <div className="-ml-2 mt-1 flex flex-wrap gap-1">
                {asking === p.id ? (
                  <><Button type="button" size="sm" variant="danger" className="ml-2" disabled={pending} onClick={() => run(() => actions.remove(owner, p.id), (r) => { setAsking(""); say(r.error ?? r.message!, Boolean(r.error)); })}>{pending ? "Retirando…" : "Retirar acesso"}</Button><Button type="button" size="sm" variant="ghost" onClick={() => setAsking("")}>Manter</Button></>
                ) : (
                  <><button type="button" className={small} disabled={pending} onClick={() => run(() => actions.reset(owner, p.id), (r) => (r.created ? setReady(r.created) : say(r.error!, true)))}><KeyRound aria-hidden className="h-3.5 w-3.5" />Nova senha</button><button type="button" className={small} onClick={() => setAsking(p.id)}><UserX aria-hidden className="h-3.5 w-3.5" />Retirar</button></>
                )}
              </div>
            </li>
          ))}
        </ul>
      ) : <p className="mt-2 text-sm text-neutral-600">{open ? words.none : words.closed}</p>}
      {open && <Button type="button" variant="outline" size="sm" className="mt-3 w-full" onClick={() => { setState({}); setForm(people.length ? { name: "", email: "" } : { name: contact, email }); }}>{people.length ? "Liberar para outra pessoa" : "Liberar acesso"}</Button>}
      {form && (
        <Sheet title={words.sheet} subtitle="A pessoa entra com este e-mail e uma senha provisória." onClose={() => setForm(null)}>
          <form noValidate className="space-y-4" onSubmit={(e) => { e.preventDefault(); run(() => actions.create({ owner, ...form }), (r) => { if (r.created) { setForm(null); setReady(r.created); } else setState(r); }); }}>
            {state.error && <Alert tone="error">{state.error}</Alert>}
            <Field label="Nome" htmlFor="acesso-nome" error={state.fields?.name}><Input id="acesso-nome" value={form.name} onChange={(e) => { setState({}); setForm({ ...form, name: e.target.value }); }} aria-invalid={Boolean(state.fields?.name)} /></Field>
            <Field label="E-mail" htmlFor="acesso-email" error={state.fields?.email}><Input id="acesso-email" type="email" autoComplete="off" value={form.email} onChange={(e) => { setState({}); setForm({ ...form, email: e.target.value }); }} aria-invalid={Boolean(state.fields?.email)} /></Field>
            <Button size="lg" className="w-full" disabled={pending}>{pending ? "Criando…" : "Criar acesso"}</Button>
          </form>
        </Sheet>
      )}
      {ready && (
        <Sheet title="Acesso pronto" subtitle="A senha só aparece agora. Mande para a pessoa ou anote." onClose={() => setReady(null)}>
          <dl className="space-y-3 rounded-2xl bg-neutral-100 p-4 text-sm">
            <div><dt className="text-neutral-600">E-mail</dt><dd className="select-all break-all font-medium text-navy-950">{ready.email}</dd></div>
            <div><dt className="text-neutral-600">Senha provisória</dt><dd className="select-all break-all font-mono text-base text-navy-950" data-testid="senha">{ready.password}</dd></div>
          </dl>
          <div className="mt-5 grid gap-2">
            <a href={`${whatsapp ?? "https://wa.me/"}?text=${encodeURIComponent(message!)}`} target="_blank" rel="noopener noreferrer" className={buttonClass("primary", "lg", "w-full")}><MessageCircle aria-hidden className="h-5 w-5" />Mandar pelo WhatsApp</a>
            <Button type="button" variant="outline" size="lg" onClick={() => navigator.clipboard.writeText(message!).then(() => say("Mensagem copiada."), () => say("Não foi possível copiar. Selecione o texto.", true))}>Copiar mensagem</Button>
          </div>
        </Sheet>
      )}
      <Toast notice={notice} onClose={() => setNotice(null)} />
    </Card>
  );
}
