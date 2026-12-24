import { HeroArt } from "./hero-art";

/** Topo das telas simples: título, explicação e ações, sobre o fundo escuro da marca. */
export function PageHeader({ title, description, children }: { title: string; description?: string; children?: React.ReactNode }) {
  return (
    <section className="hero">
      <HeroArt />
      <div className="stagger-list relative">
        <h1 className="break-words pr-10 text-[1.75rem] font-bold leading-tight sm:text-4xl">{title}</h1>
        {description && <p className="mt-1.5 max-w-2xl text-sm text-navy-100">{description}</p>}
        {children && <div className="mt-5">{children}</div>}
      </div>
    </section>
  );
}
