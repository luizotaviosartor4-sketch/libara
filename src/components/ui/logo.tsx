import { cn } from "@/lib/utils/format";

/* Logo oficial em vetor, redesenhada sobre public/brand/logo-original.jpg. */
const STEMS = "M22 80H74V322H22ZM113 137.5H196V322H140V178.5H113Z";
const B_AND_R =
  "M235 102L254 80H294.5V169C306 148 328 136 356 136C405 136 439 175 439 231C439 287 405 326 354 326C322 326 300 316 287 297V322H235Z" +
  "M336.7 180C310 180 290 201 290 230.2C290 259.5 310 280.5 336.7 280.5C364 280.5 383.5 259.5 383.5 230.2C383.5 201 364 180 336.7 180Z" +
  "M643.5 137.5H697V166C706 147 723 136.5 746 136.5C751 136.5 756 137 760 138V184C756 183 750 183 744 183C713 183 697.5 204 697.5 240V322H643.5Z";
const A =
  "M467 146.5C490 139 512 136 534 136C590 136 618 163 618 216V322H567.5V300C552 318 534 326 508 326C469 326 444 304 444 271C444 231 476 210.5 536 210.5H567C567 190 553 180 524 180C505 180 486 182 467 186.5Z" +
  "M539 240.5C512 240.5 499.5 249 499.5 266C499.5 280 510 288 527 288C551 288 567 272 567 246V240.5Z";

function Dot({ animated }: { animated?: boolean }) {
  return (
    <g className={cn("fill-accent-500", animated && "animate-logo-dot [transform-box:fill-box] [transform-origin:center]")}>
      <rect x="167.5" y="22.5" width="73" height="73" rx="7" transform="rotate(-16 204 59)" />
    </g>
  );
}

const sizes = { sm: "h-5", md: "h-7", lg: "h-14" } as const;

/** inverted = sobre fundo escuro. animated = o quadrado verde salta (telas de carregamento). */
export function Logo({ size = "md", inverted, animated, className }: {
  size?: keyof typeof sizes; inverted?: boolean; animated?: boolean; className?: string;
}) {
  return (
    <svg viewBox="20 12 914 316" role="img" aria-label="libara"
      className={cn("inline-block w-auto shrink-0 overflow-visible", sizes[size], inverted ? "fill-white" : "fill-navy-950", className)}>
      <g fillRule="evenodd"><path d={STEMS} /><path d={B_AND_R} /><path d={A} /><path d={A} transform="translate(313)" /></g>
      <Dot animated={animated} />
    </svg>
  );
}

/** Só o "li" com o quadrado, para espaços pequenos. Sobre fundo escuro. */
export function LogoMark({ animated, className }: { animated?: boolean; className?: string }) {
  return (
    <svg viewBox="20 12 230 312" aria-hidden className={cn("w-auto overflow-visible fill-white", className)}>
      <path d={STEMS} /><Dot animated={animated} />
    </svg>
  );
}
