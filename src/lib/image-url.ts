/** URL pública de uma imagem do bucket "products" (seguro para o navegador). */
export function productImageUrlClient(path: string): string {
  if (/^https?:\/\//.test(path)) return path;
  const base = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
  return `${base}/storage/v1/object/public/products/${path.split("/").map(encodeURIComponent).join("/")}`;
}
