/** O quadrado da logo, grande e cortado no canto do topo. No computador fica apagado, porque os botões da tela passam por cima. O elemento de fora precisa ser "relative". */
export function HeroArt() {
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
      <span className="animate-hero-art absolute -right-20 -top-24 block lg:-right-16 lg:-top-40">
        <span className="animate-hover block [animation-duration:11s]">
          <span className="block h-64 w-64 rotate-[-14deg] rounded-[24%] bg-linear-to-bl from-accent-500/35 to-accent-500/0 ring-1 ring-inset ring-accent-500/20 lg:h-96 lg:w-96" />
        </span>
      </span>
      <span className="animate-hero-art absolute -right-10 top-[3.4rem] block [animation-delay:120ms] lg:-top-6 lg:right-14">
        <span className="animate-hover block">
          <span className="block h-16 w-16 rotate-12 rounded-[24%] bg-linear-to-br from-accent-400 to-accent-600 shadow-[0_18px_40px_-8px_rgb(103_224_145/0.45)] lg:h-32 lg:w-32 lg:opacity-25" />
        </span>
      </span>
      <span className="animate-hero-art absolute right-[4.5rem] top-[7.4rem] hidden [animation-delay:220ms] lg:right-56 lg:top-20 lg:block">
        <span className="animate-hover block [animation-duration:5s]">
          <span className="block h-7 w-7 rotate-[24deg] rounded-[24%] bg-accent-500/40" />
        </span>
      </span>
    </div>
  );
}
