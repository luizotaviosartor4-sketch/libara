const AWNING = [0, 1, 2, 3, 4, 5];
const box = "[transform-box:fill-box]";

/** Ilustração animada para telas vazias: uma loja, com o quadrado da LIBARA saltando no telhado. */
export function StoreScene({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 240 190" aria-hidden className={className}>
      <ellipse cx="120" cy="172" rx="92" ry="8" className="fill-navy-950/8" />
      <g className={`animate-pop [transform-origin:center_bottom] ${box}`}>
        <rect x="52" y="84" width="136" height="88" rx="8" className="fill-navy-950" />
        <rect x="66" y="112" width="62" height="42" rx="5" className="fill-white/12" />
        {/* Prateleira com mercadorias */}
        {[74, 91, 108].map((x, i) => (
          <rect key={x} x={x} y={134 - (i % 2) * 5} width="12" height={14 + (i % 2) * 5} rx="2.5"
            className={`animate-pop [transform-origin:center_bottom] ${box} ${i === 1 ? "fill-accent-500" : "fill-white/70"}`} style={{ animationDelay: `${600 + i * 110}ms` }} />
        ))}
        <rect x="70" y="148" width="54" height="2.5" rx="1.25" className="fill-white/40" />
        <rect x="142" y="112" width="32" height="60" rx="5" className="fill-white/90" />
        <circle cx="167" cy="143" r="2.5" className="fill-navy-950" />
        {/* Placa "aberto", balançando */}
        <g className={`animate-sway [transform-origin:center_top] ${box}`}>
          <path d="M158 118L150 126M158 118L166 126" className="stroke-navy-950/50" strokeWidth="1.2" />
          <rect x="148" y="125" width="20" height="9" rx="2.5" className="fill-accent-500" />
        </g>
      </g>
      {/* Toldo */}
      {AWNING.map((i) => (
        <g key={i} className={`animate-letter [transform-origin:center_top] ${box}`} style={{ animationDelay: `${250 + i * 60}ms` }}>
          <path d={`M${44 + i * 25.4} 66h25.4v26a12.7 12.7 0 0 1-25.4 0z`} className={i % 2 ? "fill-white stroke-neutral-200" : "fill-accent-500"} />
        </g>
      ))}
      <rect x="44" y="58" width="152.4" height="10" rx="4" className="fill-navy-800" />
      {/* Quadrado da marca */}
      <g className={`animate-dot-drop [transform-origin:center] ${box}`}>
        <g className={`animate-dot-jump [transform-origin:center] ${box}`}>
          <rect x="108" y="33" width="24" height="24" rx="3" className="fill-accent-500" />
        </g>
      </g>
      {/* Brilhos */}
      {[[28, 60, 0], [212, 46, 700], [204, 104, 1300], [34, 118, 1800]].map(([x, y, delay]) => (
        <path key={delay} d={`M${x} ${y! - 6}q1 5 6 6q-5 1-6 6q-1-5-6-6q5-1 6-6z`}
          className={`animate-twinkle fill-accent-600 [transform-origin:center] ${box}`} style={{ animationDelay: `${delay}ms` }} />
      ))}
    </svg>
  );
}
