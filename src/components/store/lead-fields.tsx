"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Check } from "lucide-react";
import { Card, Field, FloatingSquares, Input, Select } from "@/components/ui";
import { readTrack, type Track } from "@/lib/acquisition";
import { UF } from "@/lib/validation/uf";

const KEY = "libara:origem";
/** Guarda de onde a visita veio só enquanto a aba está aberta, para a campanha não se perder se a pessoa passear pelo site. */
export function rememberTrack(): Track {
  try {
    const now = readTrack(location.search, document.referrer, location.hostname);
    if (now.utm_campaign || now.utm_source) { sessionStorage.setItem(KEY, JSON.stringify(now)); return now; }
    const before = sessionStorage.getItem(KEY);
    if (before) return JSON.parse(before) as Track;
    if (now.referrer) sessionStorage.setItem(KEY, JSON.stringify(now));
    return now;
  } catch { return {}; }
}
export function TrackFields() {
  const [track, setTrack] = useState<Track>({});
  useEffect(() => setTrack(rememberTrack()), []);
  return (
    <>
      {Object.entries(track).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
      <div aria-hidden className="absolute -left-[9999px] h-px w-px overflow-hidden"><label>Site<input type="text" name="site" tabIndex={-1} autoComplete="off" /></label></div>
    </>
  );
}

type Values = Record<string, string>;
/** Quem é a empresa e como falar com ela: igual nos dois formulários públicos. */
export function ContactFields({ v, err }: { v: Values; err: Values }) {
  const text = (name: string, props: React.InputHTMLAttributes<HTMLInputElement> = {}) => <Input id={name} name={name} defaultValue={v[name] ?? ""} aria-invalid={Boolean(err[name])} {...props} />;
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <Field label="Nome da empresa" htmlFor="company_name" error={err.company_name}>{text("company_name", { autoComplete: "organization", maxLength: 160 })}</Field>
      <Field label="Seu nome" htmlFor="contact_name" error={err.contact_name}>{text("contact_name", { autoComplete: "name", maxLength: 120 })}</Field>
      <Field label="WhatsApp com DDD" htmlFor="phone" error={err.phone}>{text("phone", { type: "tel", autoComplete: "tel-national", placeholder: "(11) 99999-0000" })}</Field>
      <Field label="E-mail" htmlFor="email" error={err.email}>{text("email", { type: "email", autoComplete: "email" })}</Field>
      <Field label="CNPJ (opcional)" htmlFor="document" error={err.document}>{text("document", { inputMode: "numeric", autoComplete: "off", placeholder: "00.000.000/0000-00" })}</Field>
      <div className="grid grid-cols-[minmax(0,1fr)_6rem] gap-4">
        <Field label="Cidade" htmlFor="city" error={err.city}>{text("city", { autoComplete: "address-level2", maxLength: 100 })}</Field>
        <Field label="Estado" htmlFor="state" error={err.state}><Select id="state" name="state" defaultValue={v.state ?? ""} aria-invalid={Boolean(err.state)}><option value="">UF</option>{UF.map((u) => <option key={u}>{u}</option>)}</Select></Field>
      </div>
    </div>
  );
}

export function Tick({ name, checked, error, children }: { name: string; checked?: boolean; error?: string; children: React.ReactNode }) {
  return (
    <div>
      <label className="flex cursor-pointer items-start gap-3 text-sm leading-relaxed text-neutral-800">
        <input type="checkbox" name={name} defaultChecked={checked} aria-invalid={Boolean(error)} className="mt-0.5 h-5 w-5 shrink-0 accent-navy-950" /><span>{children}</span>
      </label>
      {error && <p className="mt-1 pl-8 text-xs font-medium text-red-600">{error}</p>}
    </div>
  );
}
export const PrivacyLink = () => <Link href="/privacidade" className="font-medium text-accent-700 underline">Política de privacidade</Link>;

export function Sent({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <Card className="relative overflow-hidden px-6 py-10 text-center">
      <FloatingSquares />
      <div className="stagger-list relative" role="status">
        <span aria-hidden className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-accent-500 text-navy-950"><Check className="h-7 w-7" /></span>
        <h2 className="mt-4 text-xl font-semibold text-navy-950">{title}</h2>
        <div className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-neutral-700">{children}</div>
      </div>
    </Card>
  );
}
