const box = "[transform-box:fill-box]";

/** Ilustração animada para negociações: uma proposta que se preenche e recebe o "de acordo". */
export function DealScene({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 248 160" aria-hidden className={className}>
      <ellipse cx="124" cy="149" rx="84" ry="7" className="fill-navy-950/8" />
      <g className={`animate-sway [transform-origin:center_bottom] ${box}`}><rect x="66" y="34" width="86" height="108" rx="8" className="fill-neutral-300" transform="rotate(-6 109 88)" /></g>
      <rect x="78" y="24" width="92" height="118" rx="8" className="fill-white stroke-navy-950" strokeWidth="4" />
      <rect x="90" y="37" width="34" height="8" rx="3" className="fill-navy-950" />
      {[58, 74, 90].map((y, i) => (
        <g key={y} className={`animate-grow-x [transform-origin:left] ${box}`} style={{ animationDelay: `${450 + i * 200}ms` }}>
          <rect x="90" y={y} width="10" height="8" rx="2.5" className="fill-accent-500" />
          <rect x="105" y={y + 2} width={[46, 36, 42][i]} height="4" rx="2" className="fill-neutral-300" />
        </g>
      ))}
      <rect x="90" y="110" width="68" height="3" rx="1.5" className="fill-neutral-200" />
      <g className={`animate-dot-drop [transform-origin:center] ${box}`} style={{ animationDelay: "1.1s" }}>
        <circle cx="168" cy="122" r="21" className="fill-accent-500 stroke-white" strokeWidth="4" />
        <path d="m158 122 7 7 13-14" className="fill-none stroke-navy-950" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
      </g>
      {[[52, 50, 0], [196, 46, 800], [206, 96, 1500]].map(([x, y, delay]) => (
        <path key={delay} d={`M${x} ${y! - 6}q1 5 6 6q-5 1-6 6q-1-5-6-6q5-1 6-6z`} className={`animate-twinkle fill-accent-600 [transform-origin:center] ${box}`} style={{ animationDelay: `${delay}ms` }} />
      ))}
    </svg>
  );
}
