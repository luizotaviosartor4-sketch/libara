/** Número cujos algarismos entram rolando. Mostra sempre o valor real, sem contagem intermediária. */
export function RollingNumber({ value }: { value: number }) {
  return (
    <>
      <span className="sr-only">{value.toLocaleString("pt-BR")}</span>
      <span aria-hidden className="inline-flex overflow-hidden">
        {[...value.toLocaleString("pt-BR")].map((char, i) => (
          // A chave inclui o valor: quando o número muda, ele rola de novo.
          <span key={`${value}-${i}`} className="animate-roll" style={{ animationDelay: `${180 + i * 70}ms` }}>{char}</span>
        ))}
      </span>
    </>
  );
}
