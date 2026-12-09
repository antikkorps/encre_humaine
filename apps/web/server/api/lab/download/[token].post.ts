/**
 * Remise du fichier — `POST /api/lab/download/:token` (docs/05-shop.md §6 et
 * §13.5). POST (bouton de la page), jamais GET : un lien suivi par un scanner ne
 * télécharge rien. Ressource gratuite d'abord, sinon achat (un seul essai).
 */
export default defineEventHandler(async (event) => {
  const token = getRouterParam(event, "token") ?? "";
  enforceRateLimit(event, "lab-download", { limit: 10, windowMs: 60_000 });
  if (!isDownloadToken(token)) return sendRedirect(event, "/laboratoire", 303);

  const db = serverDb();
  const page = `/laboratoire/telechargement/${token}`;
  const request = await findFreeDownload(db, token);
  if (!request) {
    const grant = await findGrantByToken(db, token);
    // Lien inconnu : la page sait le dire, pas une erreur brute.
    return grant ? sendPaidDownload(event, grant, page) : sendRedirect(event, page, 303);
  }

  const product = await loadFreeProduct(request.productSlug);
  const body = product ? await fetchProductFile(product) : null;
  if (!product || !body) return sendRedirect(event, product ? `${page}?erreur` : page, 303);
  await countDownload(db, request.id);
  return sendProductFile(event, product, body);
});
