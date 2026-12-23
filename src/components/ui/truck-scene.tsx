const box = "[transform-box:fill-box]";

/** Ilustração animada para pedidos e entregas: o caminhão da LIBARA na estrada. */
export function TruckScene({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 248 160" aria-hidden className={className}>
      <ellipse cx="126" cy="143" rx="98" ry="6" className="fill-navy-950/8" />
      <path d="M14 137h220" className="stroke-neutral-300" strokeWidth="4" strokeLinecap="round" />
      {[[10, 62, 34, 0], [2, 82, 24, 350], [16, 102, 28, 700]].map(([x, y, w, delay]) => (
        <path key={y} d={`M${x} ${y}h${w}`} className="animate-wind fill-none stroke-accent-600" strokeWidth="4" strokeLinecap="round" style={{ animationDelay: `${delay}ms` }} />
      ))}
      <g className={`animate-sway [animation-duration:1.4s] [transform-origin:center_bottom] ${box}`}>
        <rect x="58" y="42" width="102" height="80" rx="9" className="fill-navy-950" />
        <path d="M164 66h28c5 0 8 2 11 6l15 21c2 3 3 5 3 9v14c0 4-3 6-6 6h-51z" className="fill-accent-500" />
        <path d="M176 77h15c3 0 5 1 6 3l10 15h-31z" className="fill-white" />
        <rect x="213" y="104" width="8" height="8" rx="2" className="fill-white" />
        <rect x="52" y="118" width="170" height="7" rx="3.5" className="fill-navy-700" />
        {[[78, 82, 350], [100, 82, 500], [122, 82, 650], [89, 60, 850], [111, 60, 1000]].map(([x, y, delay], i) => (
          <rect key={delay} x={x} y={y} width="19" height="19" rx="4" className={`animate-dot-drop [transform-origin:center] ${box} ${i % 2 ? "fill-white" : "fill-accent-500"}`} style={{ animationDelay: `${delay}ms` }} />
        ))}
      </g>
      {[88, 190].map((cx) => (
        <g key={cx} className={`animate-spin-slow [animation-duration:1.6s] [transform-origin:center] ${box}`}>
          <circle cx={cx} cy="124" r="15" className="fill-navy-950 stroke-white" strokeWidth="4" />
          <path d={`M${cx - 6} 124h12M${cx} 118v12`} className="stroke-accent-500" strokeWidth="4" strokeLinecap="round" />
        </g>
      ))}
    </svg>
  );
}
