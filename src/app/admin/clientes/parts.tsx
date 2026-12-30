import { Mail, MessageCircle, Phone } from "lucide-react";
import { SideIcon } from "@/components/ui/side";
import type { Audience } from "@/lib/acquisition";
import { whatsappUrl } from "@/lib/crm/leads";
import type { ContactEntity } from "@/lib/crm/scripts";
import { WhatsAppButton } from "../whatsapp/button";
import { cn } from "@/lib/utils/format";

export function initials(name: string) {
  const words = name.split(/\s+/).filter((w) => /^[\p{L}\d]/u.test(w) && !/^(de|da|do|das|dos|e)$/i.test(w));
  return ((words[0]?.[0] ?? "?") + (words[1]?.[0] ?? "")).toUpperCase();
}

/** Com "side", o canto mostra se é lojista (carrinho) ou fornecedor (caixa). */
export function Avatar({ name, large, side }: { name: string; large?: boolean; side?: Audience }) {
  return (
    <span aria-hidden className={cn("relative grid shrink-0 place-items-center rounded-2xl font-brand font-semibold", large ? "h-16 w-16 bg-white text-xl text-navy-950" : "brand-surface h-12 w-12 text-base text-white")}>
      {initials(name)}
      {side ? <SideIcon side={side} className={cn("absolute -right-1.5 -top-1.5 ring-2", large ? "h-7 w-7 ring-navy-950" : "h-6 w-6 ring-white")} /> : <span className={cn("animate-dot-drop absolute -right-1 -top-1 rounded-[22%] bg-accent-500 ring-2", large ? "h-4.5 w-4.5 ring-navy-950" : "h-3.5 w-3.5 ring-white")} />}
    </span>
  );
}

/** Só abrem o aplicativo: quem envia a mensagem é a pessoa. Com "contact", o WhatsApp passa antes pelo painel de scripts. */
export function ContactShortcuts({ name, phone, whatsapp = phone, email, labels, contact }: {
  name: string; phone: string | null; whatsapp?: string | null; email: string | null; labels?: boolean; contact?: { entity: ContactEntity; id: string };
}) {
  const wa = whatsappUrl(whatsapp);
  const call = (phone || whatsapp || "").replace(/\D/g, "");
  const items = [
    ...(wa ? [{ href: wa, icon: MessageCircle, text: "WhatsApp", label: `Abrir WhatsApp de ${name}` }] : []),
    ...(call ? [{ href: `tel:+55${call}`, icon: Phone, text: "Ligar", label: `Ligar para ${name}` }] : []),
    ...(email ? [{ href: `mailto:${email}`, icon: Mail, text: "E-mail", label: `Escrever e-mail para ${name}` }] : []),
  ];
  const look = cn("transition duration-200 active:scale-90", labels
    ? "flex h-11 flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl bg-white/10 px-2 text-sm font-medium text-white ring-1 ring-inset ring-white/15 hover:bg-white/20"
    : "grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-neutral-200 bg-white text-navy-950 hover:-translate-y-0.5 hover:border-accent-600 hover:bg-accent-50");
  return items.map(({ href, icon: Icon, text, label }) => (contact && href === wa ? (
    <WhatsAppButton key={text} {...contact} name={name} label={label} className={look}><Icon aria-hidden className="h-[1.125rem] w-[1.125rem] shrink-0" />{labels && text}</WhatsAppButton>
  ) : (
    <a key={text} href={href} aria-label={label} {...(href.startsWith("http") && { target: "_blank", rel: "noopener noreferrer" })}
      className={look}>
      <Icon aria-hidden className="h-[1.125rem] w-[1.125rem] shrink-0" />{labels && text}
    </a>
  )));
}
