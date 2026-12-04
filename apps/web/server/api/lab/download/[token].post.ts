import type { FreeProduct } from "~~/server/utils/shop-detail";

/**
 * Remise du fichier — `POST /api/lab/download/:token` (docs/05-shop.md §13.5).
 * POST (bouton de la page), jamais GET : un lien suivi par un scanner ne
 * télécharge rien. Le fichier est lu dans Directus avec le compte serveur et
 * transmis en flux : aucune adresse du CMS ne part vers le navigateur, et le
 * fichier n'a pas d'URL publique (le rôle Public ne lit que les images).
 */
export default defineEventHandler(async (event) => {
  const token = getRouterParam(event, "token") ?? "";
  enforceRateLimit(event, "lab-download", { limit: 10, windowMs: 60_000 });
  const db = serverDb();
  const request = isDownloadToken(token) ? await findFreeDownload(db, token) : null;
  const product = request ? await loadFreeProduct(request.productSlug) : null;
  // Lien expiré ou ressource retirée : la page sait le dire, pas une erreur brute
  // (le bouton est un formulaire natif, la réponse s'affiche telle quelle).
  if (!request || !product) return sendRedirect(event, pagePath(token), 303);

  const upstream = await fetchProductFile(product);
  if (!upstream) return sendRedirect(event, `${pagePath(token)}?erreur`, 303);
  await countDownload(db, request.id);
  // Pas de Content-Length recopié : si la réponse du CMS était compressée, la
  // longueur annoncée ne serait plus celle du flux décodé (fichier tronqué).
  setResponseHeaders(event, {
    "Content-Type": product.file.type || "application/octet-stream",
    "Content-Disposition": attachmentHeader(product),
    "Cache-Control": "private, no-store",
    "X-Robots-Tag": "noindex",
    "X-Content-Type-Options": "nosniff",
  });
  return sendStream(event, upstream);
});

/** Jeton hors format → page d'accueil du Laboratoire (rien à réafficher). */
const pagePath = (token: string) =>
  isDownloadToken(token) ? `/laboratoire/telechargement/${token}` : "/laboratoire";

/** Lit le fichier dans Directus avec le jeton serveur ; `null` s'il est illisible. */
async function fetchProductFile(product: FreeProduct): Promise<ReadableStream | null> {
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
function attachmentHeader(product: FreeProduct): string {
  const name = product.file.filename || product.slug;
  // Repli ASCII pour les vieux clients + forme RFC 5987 pour les accents.
  const ascii = name
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^\w.\- ]+/g, "_");
  return `attachment; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(name)}`;
}
