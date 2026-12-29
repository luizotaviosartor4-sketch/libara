/** Vibração curta do celular (Android). Quem pediu menos movimento no aparelho não recebe. */
export function buzz(kind: "tap" | "done" | "error" = "tap") {
  if (typeof navigator === "undefined" || !navigator.vibrate || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  navigator.vibrate(kind === "tap" ? 8 : kind === "done" ? [10, 50, 18] : [30, 60, 30]);
}
