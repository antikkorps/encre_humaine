import type { ResourceDownload } from "@encre/db";

/**
 * Ce que la page de téléchargement affiche — `GET /api/lab/download/:token`
 * (docs/05-shop.md §6 et §13.5). Une seule adresse pour le gratuit et l'achat :
 * on cherche d'abord une ressource gratuite, puis un droit d'achat (`kind`).
 * Lecture seule : afficher la page ne compte rien, les scanners de liens des
 * messageries ne consomment donc rien. Jeton inconnu → 410, sans rien révéler.
 */
export default defineEventHandler(async (event) => {
  const token = getRouterParam(event, "token") ?? "";
  enforceRateLimit(event, "lab-download-info", { limit: 30, windowMs: 60_000 });
  if (!isDownloadToken(token)) throw goneError();

  const db = serverDb();
  const request = await findFreeDownload(db, token);
  if (request) return describeFreeDownload(request);
  const grant = await findGrantByToken(db, token);
  if (grant) return describeGrant(grant);
  throw goneError();
});

const goneError = () => createError({ statusCode: 410, statusMessage: "Lien expiré" });

/** Ni l'e-mail ni le fichier : le lien se transfère, l'adresse n'a pas à suivre. */
async function describeFreeDownload(request: ResourceDownload) {
  const product = await loadFreeProduct(request.productSlug);
  return {
    kind: "free" as const,
    name: product?.name ?? request.productName,
    slug: request.productSlug,
    expiresAt: request.expiresAt.toISOString(),
    /** Le mail est-il parti ? La page ne doit rien promettre qui n'existe pas. */
    emailSent: request.emailSent,
    newsletterRequested: request.newsletterOptIn,
    /** `null` : la ressource a été retirée depuis la demande. */
    file: product ? { format: product.file.format, size: product.file.size } : null,
  };
}
