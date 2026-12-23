/** Número cujos algarismos entram rolando. Mostra sempre o valor real, sem contagem intermediária. */
export function RollingNumber({ value, format = (n) => n.toLocaleString("pt-BR") }: { value: number; format?: (n: number) => string }) {
  const text = format(value);
  return (
    <>
      <span className="sr-only">{text}</span>
      <span aria-hidden className="inline-flex overflow-hidden whitespace-pre">
        {[...text].map((char, i) => (
          // A chave inclui o valor: quando o número muda, ele rola de novo.
          <span key={`${value}-${i}`} className="animate-roll" style={{ animationDelay: `${180 + i * 70}ms` }}>{char}</span>
        ))}
      </span>
    </>
  );
}
