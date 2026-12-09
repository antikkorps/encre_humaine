import type { H3Event } from "h3";
import type { ProductFileRef } from "./lab-product";

/**
 * Remise d'un fichier du Laboratoire, gratuit ou acheté — docs/05-shop.md §6 et
 * §13.5. Le fichier est lu dans Directus avec le compte serveur et transmis en
 * flux : aucune adresse du CMS ne part vers le navigateur, et le fichier n'a pas
 * d'URL publique (le rôle Public ne lit que les images).
 */

/** Ce qu'il faut pour remettre un fichier : son nom d'usage et sa référence. */
export interface DeliverableFile {
  slug: string;
  file: ProductFileRef;
}

/** Lit le fichier dans Directus avec le jeton serveur ; `null` s'il est illisible. */
export async function fetchProductFile(product: DeliverableFile): Promise<ReadableStream | null> {
  const config = useRuntimeConfig();
  try {
    const response = await fetch(`${config.public.directusPublicUrl}/assets/${product.file.id}`, {
      headers: { Authorization: `Bearer ${config.directusReadToken}` },
    });
    if (response.ok && response.body) return response.body;
    console.error(`[laboratoire] fichier de ${product.slug} illisible : ${response.status}`);
  } catch (err) {
    console.error(`[laboratoire] fichier de ${product.slug} injoignable :`, err);
  }
  return null;
}

/** Nom proposé à l'enregistrement : celui du fichier d'Éléonore, sinon le slug. */
export function attachmentHeader(file: Omit<ProductFileRef, "id">, slug: string): string {
  const name = file.filename || slug;
  // Repli ASCII pour les vieux clients + forme RFC 5987 pour les accents.
  const ascii = name
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^\w.\- ]+/g, "_");
  return `attachment; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(name)}`;
}

/** Envoie le flux en pièce jointe, jamais mis en cache ni indexé. */
export function sendProductFile(event: H3Event, product: DeliverableFile, body: ReadableStream) {
  // Pas de Content-Length recopié : si la réponse du CMS était compressée, la
  // longueur annoncée ne serait plus celle du flux décodé (fichier tronqué).
  setResponseHeaders(event, {
    "Content-Type": product.file.type || "application/octet-stream",
    "Content-Disposition": attachmentHeader(product.file, product.slug),
    "Cache-Control": "private, no-store",
    "X-Robots-Tag": "noindex",
    "X-Content-Type-Options": "nosniff",
  });
  return sendStream(event, body);
}

/** Le minimum d'une réponse Node pour savoir si l'envoi est allé au bout. */
interface ClosableResponse {
  once(event: "close", listener: () => void): unknown;
  readonly writableFinished: boolean;
}

/**
 * Appelle `settle(true)` si la réponse est partie en entier, `settle(false)` si
 * la connexion s'est fermée avant (client parti, flux du CMS coupé). `close` est
 * le seul événement émis dans tous les cas, `writableFinished` les distingue.
 */
export function whenResponseClosed(res: ClosableResponse, settle: (finished: boolean) => void) {
  res.once("close", () => settle(res.writableFinished));
}
