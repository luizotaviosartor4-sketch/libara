/** Um balão de conversa com o gráfico da resposta e o quadrado da marca. */
export function MindScene({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 240 150" fill="none" aria-hidden className={className}>
      <ellipse cx="120" cy="140" rx="78" ry="5" fill="#e7e7e5" />
      <g className="animate-enter">
        <path d="M52 22h136a16 16 0 0 1 16 16v60a16 16 0 0 1-16 16h-84l-22 19v-19H52a16 16 0 0 1-16-16V38a16 16 0 0 1 16-16Z" fill="#0a0a0a" />
        <rect x="58" y="42" width="54" height="6" rx="3" fill="#525250" /><rect x="58" y="55" width="36" height="6" rx="3" fill="#3a3a39" />
        {[18, 30, 24, 42].map((h, i) => <rect key={i} x={126 + i * 15} y={96 - h} width="9" height={h} rx="2" fill={i === 3 ? "#67e091" : "#525250"} className="animate-grow-y origin-bottom [transform-box:fill-box]" style={{ animationDelay: `${0.35 + i * 0.12}s` }} />)}
        <rect x="58" y="80" width="16" height="16" rx="3.5" fill="#67e091" className="animate-dot-jump [transform-box:fill-box] [transform-origin:50%_100%]" />
      </g>
      {[[214, 26, 12], [24, 58, 9], [206, 126, 8]].map(([x, y, s], i) => <rect key={i} x={x} y={y} width={s} height={s} rx="2.5" fill="#a8eec3" className="animate-twinkle [transform-box:fill-box] origin-center" style={{ animationDelay: `${i * 0.7}s` }} />)}
    </svg>
  );
}
