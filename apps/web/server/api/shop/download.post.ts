/**
 * Téléchargement depuis la page de confirmation —
 * `POST /api/shop/download?session_id=…` (docs/05-shop.md §6). Même compteur que
 * le lien du mail : télécharger ici utilise ce lien (dit sur la page).
 */
export default defineEventHandler(async (event) => {
  enforceRateLimit(event, "shop-download", { limit: 10, windowMs: 60_000 });
  const sessionId = String(getQuery(event).session_id ?? "");
  if (!isCheckoutSessionId(sessionId)) return sendRedirect(event, "/laboratoire", 303);

  const page = `/laboratoire/confirmation?session_id=${sessionId}`;
  const grant = await findGrantBySession(serverDb(), sessionId);
  return grant ? sendPaidDownload(event, grant, page) : sendRedirect(event, page, 303);
});
