const box = "[transform-box:fill-box]";
const ITEMS = [
  [62, 44, 26, 32, "fill-navy-950"], [94, 52, 34, 24, "fill-accent-500"], [134, 40, 20, 36, "fill-navy-800"], [160, 50, 26, 26, "fill-neutral-300"],
  [60, 102, 36, 26, "fill-accent-500"], [102, 94, 22, 34, "fill-neutral-300"], [130, 100, 30, 28, "fill-navy-950"], [166, 106, 20, 22, "fill-navy-800"],
] as const;

/** Ilustração animada para produtos: prateleiras que se enchem. */
export function ShelfScene({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 248 160" aria-hidden className={className}>
      <ellipse cx="124" cy="149" rx="92" ry="7" className="fill-navy-950/8" />
      <path d="M46 24v122M202 24v122" className="stroke-navy-950" strokeWidth="5" strokeLinecap="round" />
      {[78, 130].map((y) => <rect key={y} x="42" y={y} width="164" height="6" rx="3" className="fill-navy-950" />)}
      {ITEMS.map(([x, y, w, h, fill], i) => (
        <g key={i} className={`animate-dot-drop [transform-origin:center_bottom] ${box}`} style={{ animationDelay: `${250 + i * 110}ms` }}>
          <rect x={x} y={y} width={w} height={h} rx="4" className={fill} />
          <rect x={x + 5} y={y + h / 2 - 1.5} width={w - 10} height="3" rx="1.5" className="fill-white/45" />
        </g>
      ))}
      {/* Etiqueta de preço balançando */}
      <g className={`animate-sway [transform-origin:center_top] ${box}`}>
        <path d="M111 84v8" className="stroke-navy-950/40" strokeWidth="1.5" />
        <rect x="99" y="91" width="24" height="12" rx="3" className="fill-white stroke-neutral-300" />
        <path d="M104 97h14" className="stroke-accent-600" strokeWidth="2.5" strokeLinecap="round" />
      </g>
      {[[26, 52, 0], [222, 40, 800], [224, 112, 1500]].map(([x, y, delay]) => (
        <path key={delay} d={`M${x} ${y! - 6}q1 5 6 6q-5 1-6 6q-1-5-6-6q5-1 6-6z`} className={`animate-twinkle fill-accent-600 [transform-origin:center] ${box}`} style={{ animationDelay: `${delay}ms` }} />
      ))}
    </svg>
  );
}
