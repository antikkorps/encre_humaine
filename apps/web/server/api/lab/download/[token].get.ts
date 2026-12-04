/**
 * Ce que la page de téléchargement affiche — `GET /api/lab/download/:token`
 * (docs/05-shop.md §13.5). Lecture seule : afficher la page ne compte rien, les
 * scanners de liens des messageries ne consomment donc rien. Jeton inconnu ou
 * expiré → 410, sans rien révéler. Ni l'e-mail ni le fichier ne sont renvoyés :
 * le lien se transfère, l'adresse de la personne n'a pas à suivre.
 */
export default defineEventHandler(async (event) => {
  const token = getRouterParam(event, "token") ?? "";
  enforceRateLimit(event, "lab-download-info", { limit: 30, windowMs: 60_000 });
  const request = isDownloadToken(token) ? await findFreeDownload(serverDb(), token) : null;
  if (!request) throw createError({ statusCode: 410, statusMessage: "Lien expiré" });

  const product = await loadFreeProduct(request.productSlug);
  return {
    name: product?.name ?? request.productName,
    slug: request.productSlug,
    expiresAt: request.expiresAt.toISOString(),
    /** Le mail est-il parti ? La page ne doit rien promettre qui n'existe pas. */
    emailSent: request.emailSent,
    newsletterRequested: request.newsletterOptIn,
    /** `null` : la ressource a été retirée depuis la demande. */
    file: product ? { format: product.file.format, size: product.file.size } : null,
  };
});
