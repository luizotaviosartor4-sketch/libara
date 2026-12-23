const box = "[transform-box:fill-box]";

/** Ilustração animada para telas de fornecedores vazias: um caminhão carregado com a caixa da LIBARA. */
export function SupplyScene({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 240 150" aria-hidden className={className}>
      <ellipse cx="120" cy="132" rx="98" ry="7" className="fill-navy-950/8" />
      <g className="animate-slide-in">
        {/* Baú com as caixas */}
        <rect x="36" y="42" width="112" height="72" rx="8" className="fill-navy-950" />
        <rect x="46" y="52" width="92" height="46" rx="5" className="fill-white/10" />
        {[[54, 74, 0], [80, 74, 1], [106, 74, 2], [67, 50, 3]].map(([x, y, i]) => (
          <g key={i} className={`animate-dot-drop [transform-origin:center] ${box}`} style={{ animationDelay: `${450 + i! * 130}ms` }}>
            <rect x={x} y={y} width="23" height="23" rx="3.5" className={i === 3 ? "fill-accent-500" : "fill-white/85"} />
            <path d={`M${x! + 11.5} ${y}v8`} className={i === 3 ? "stroke-navy-950/40" : "stroke-navy-950/25"} strokeWidth="3" />
          </g>
        ))}
        {/* Cabine */}
        <path d="M152 62h24a10 10 0 0 1 8.6 4.9l15 25.3a10 10 0 0 1 1.4 5.1V108a6 6 0 0 1-6 6h-43z" className="fill-accent-500" />
        <path d="M163 71h12a5 5 0 0 1 4.3 2.5L190 92h-27z" className="fill-white/85" />
        <rect x="193" y="99" width="8" height="6" rx="2" className="fill-white" />
        {[66, 170].map((x) => (
          <g key={x} className={`animate-spin-slow [transform-origin:center] ${box}`}>
            <circle cx={x} cy="116" r="14" className="fill-navy-800" />
            <circle cx={x} cy="116" r="6" className="fill-white" />
            <path d={`M${x} 105v6M${x} 121v6M${x - 11} 116h6M${x + 5} 116h6`} className="stroke-white/50" strokeWidth="2" />
          </g>
        ))}
      </g>
      {[[20, 74, 0], [12, 92, 500], [24, 108, 1000]].map(([x, y, delay]) => (
        <path key={delay} d={`M${x! - 8} ${y}h16`} className="animate-wind stroke-accent-600" strokeWidth="3" strokeLinecap="round" style={{ animationDelay: `${delay}ms` }} />
      ))}
    </svg>
  );
}
