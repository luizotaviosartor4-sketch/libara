import "server-only";
import { lookup } from "node:dns";
import http from "node:http";
import https from "node:https";
import { isIP, type LookupFunction } from "node:net";
import { isPublicAddress } from "./address";
import { isSocial, readPage, type SiteCheck } from "./analyze";

const TIMEOUT = 7_000, MAX_BYTES = 1_000_000, MAX_REDIRECTS = 4;

/** Confere o endereço na própria conexão: não há intervalo para o DNS mudar entre a checagem e o acesso. */
const publicLookup: LookupFunction = (host, options, done) => {
  lookup(host, { ...options, all: true }, (error, list) => {
    if (error) return done(error, "", 0);
    if (!list.length || !list.every((a) => isPublicAddress(a.address))) return done(new Error("endereço interno"), "", 0);
    if (options.all) done(null, list); else done(null, list[0]!.address, list[0]!.family);
  });
};

function get(url: URL): Promise<{ status: number; location?: string; body: string }> {
  return new Promise((resolve, reject) => {
    const req = (url.protocol === "https:" ? https : http).get(url, {
      lookup: publicLookup, signal: AbortSignal.timeout(TIMEOUT),
      headers: { "user-agent": "Mozilla/5.0 (compatible; analise-de-site/1.0)", accept: "text/html", "accept-encoding": "identity", "accept-language": "pt-BR" },
    }, (res) => {
      const chunks: Buffer[] = []; let size = 0;
      const end = () => resolve({ status: res.statusCode ?? 0, location: res.headers.location, body: Buffer.concat(chunks).toString("utf8") });
      res.on("data", (c: Buffer) => { chunks.push(c); size += c.length; if (size > MAX_BYTES) { end(); res.destroy(); } });
      res.on("end", end); res.on("error", reject);
    });
    req.on("error", reject);
  });
}

/** Abre só a página inicial, uma vez. Redes sociais não são acessadas. */
export async function checkSite(website: string | null): Promise<SiteCheck> {
  if (!website) return { kind: "none" };
  if (isSocial(website)) return { kind: "social", url: website };
  try {
    let url = new URL(website);
    for (let i = 0; i <= MAX_REDIRECTS; i++) {
      const host = url.hostname.replace(/^\[|\]$/g, "");
      if (!/^https?:$/.test(url.protocol) || url.port || isIP(host)) break;
      if (isSocial(url.href)) return { kind: "social", url: url.href };
      const res = await get(url);
      if (res.status >= 300 && res.status < 400 && res.location) { url = new URL(res.location, url); continue; }
      if (res.status !== 200 || !/<(html|body|head)/i.test(res.body)) break;
      return readPage(res.body, url.href);
    }
  } catch { /* não abriu: a pessoa confere pelo link */ }
  return { kind: "failed", url: website };
}
